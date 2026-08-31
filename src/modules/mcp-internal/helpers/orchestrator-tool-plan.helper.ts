import { OrchestratorToolSelectionHelpers } from './orchestrator-tool-selection.helper';

export abstract class OrchestratorToolPlanHelpers extends OrchestratorToolSelectionHelpers {
  protected abstract cleanRequiredParamText(value: string): string;

  protected isLookupToolBeforeMutation(
    toolName: string,
    toolIndex: number,
    toolConfigs: Array<{ tool?: string }>,
  ): boolean {
    if (!this.isLookupTool(toolName)) return false;

    return toolConfigs
      .slice(toolIndex + 1)
      .some((toolConfig) => this.isMutationTool(toolConfig.tool || ''));
  }

  protected isLookupTool(toolName: string): boolean {
    const normalized = toolName.toLowerCase();
    return normalized.startsWith('get') || normalized.startsWith('list');
  }

  protected isMutationTool(toolName: string): boolean {
    const normalized = toolName.toLowerCase();
    return (
      normalized.startsWith('create') ||
      normalized.startsWith('update') ||
      normalized.startsWith('delete') ||
      normalized.startsWith('duplicate') ||
      normalized.startsWith('remove')
    );
  }

  protected appendInferredLookupOnlyMutationTool(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
    availableTools: any[],
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;
    if (tools.some((entry) => this.isMutationTool(String(entry?.tool || '')))) {
      return tools;
    }

    const mutationPrefix = this.getRequestedMutationPrefix(userMessage);
    if (!mutationPrefix) return tools;

    const selectedToolNames = new Set(
      tools.map((entry) => String(entry?.tool || '')),
    );
    const selectedLookupModules = new Set(
      availableTools
        .filter(
          (tool) =>
            selectedToolNames.has(tool.name) && this.isLookupTool(tool.name),
        )
        .map((tool) => tool.module)
        .filter(Boolean),
    );
    if (selectedLookupModules.size === 0) return tools;

    const inferredMutationTool = availableTools.find((tool) => {
      const name = String(tool?.name || '');
      return (
        selectedLookupModules.has(tool?.module) &&
        name.toLowerCase().startsWith(mutationPrefix)
      );
    });
    if (!inferredMutationTool?.name) return tools;

    const parameters =
      mutationPrefix === 'update'
        ? this.extractGenericUpdateParams(userMessage, inferredMutationTool)
        : {};
    if (mutationPrefix === 'update' && Object.keys(parameters).length === 0) {
      return tools;
    }

    console.log(
      `Mutation intent detected with lookup-only plan; appending ${inferredMutationTool.name}`,
    );

    return [
      ...tools,
      {
        tool: inferredMutationTool.name,
        parameters: {
          id: null,
          ...parameters,
        },
      },
    ];
  }

  protected repairSingleLookupOnlyMutationToolSelection(
    decision: any,
    userMessage: string,
    availableTools: any[] = [],
  ): any {
    if (!decision || decision.tools) return decision;
    if (!this.isLookupTool(String(decision.tool || ''))) return decision;

    const mutationPrefix = this.getRequestedMutationPrefix(userMessage);
    if (!mutationPrefix) return decision;

    const selectedLookupTool = availableTools.find(
      (tool) => String(tool?.name || '') === String(decision.tool || ''),
    );
    if (!selectedLookupTool?.module) return decision;

    const inferredMutationTool = availableTools.find((tool) => {
      const name = String(tool?.name || '');
      return (
        tool?.module === selectedLookupTool.module &&
        name.toLowerCase().startsWith(mutationPrefix)
      );
    });
    if (!inferredMutationTool?.name) return decision;

    const parameters =
      mutationPrefix === 'update'
        ? this.extractGenericUpdateParams(userMessage, inferredMutationTool)
        : {};
    if (mutationPrefix === 'update' && Object.keys(parameters).length === 0) {
      return decision;
    }

    console.log(
      `Mutation intent detected with single lookup-only plan; appending ${inferredMutationTool.name}`,
    );

    return {
      tools: [
        {
          tool: decision.tool,
          parameters: decision.parameters || {},
        },
        {
          tool: inferredMutationTool.name,
          parameters: {
            id: null,
            ...parameters,
          },
        },
      ],
    };
  }

  protected repairRecordCreateToolSelection(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
    availableTools: any[],
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;
    if (!this.isRecordCreateIntent(userMessage)) return tools;

    const toolByName = new Map(
      availableTools.map((tool) => [String(tool?.name || ''), tool]),
    );

    return tools.map((entry) => {
      const selectedTool = toolByName.get(String(entry?.tool || ''));
      const selectedName = String(selectedTool?.name || '');
      const selectedNameLower = selectedName.toLowerCase();
      if (
        !selectedTool ||
        !selectedNameLower.startsWith('create') ||
        selectedNameLower.includes('record')
      ) {
        return entry;
      }

      const recordCreateTool = availableTools.find((candidate) => {
        const candidateName = String(candidate?.name || '').toLowerCase();
        return (
          candidate?.module === selectedTool.module &&
          candidateName.startsWith('create') &&
          candidateName.includes('record')
        );
      });
      if (!recordCreateTool?.name) return entry;

      console.log(
        `Record create intent detected; replacing ${selectedTool.name} with ${recordCreateTool.name}`,
      );

      return {
        tool: recordCreateTool.name,
        parameters: this.buildRepairedRecordCreateParams(
          entry.parameters || {},
          recordCreateTool,
          tools,
        ),
      };
    });
  }

  protected repairCreateTargetToolSelection(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
    availableTools: any[] = [],
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;
    if (this.isRecordCreateIntent(userMessage)) return tools;

    const targetCreateTool = this.findCreateToolForRequestedTarget(
      userMessage,
      availableTools,
    );
    if (!targetCreateTool?.name) return tools;

    const targetToolName = String(targetCreateTool.name).toLowerCase();
    let repaired = false;
    const normalizedTools = tools.map((entry) => {
      const toolName = String(entry?.tool || '').toLowerCase();

      if (!this.isMutationTool(toolName)) return entry;

      if (toolName === targetToolName) {
        return {
          ...entry,
          parameters: this.buildCreateParamsForTargetTool(
            entry.parameters || {},
            userMessage,
            targetCreateTool,
          ),
        };
      }

      repaired = true;

      return {
        tool: targetCreateTool.name,
        parameters: this.buildCreateParamsForTargetTool(
          entry.parameters || {},
          userMessage,
          targetCreateTool,
        ),
      };
    });

    if (!repaired) return normalizedTools;

    console.log(
      `Create intent target detected; replacing wrong mutation with ${targetCreateTool.name}`,
    );

    return normalizedTools;
  }

  protected repairSingleCreateTargetToolSelection(
    decision: any,
    userMessage: string,
    availableTools: any[] = [],
  ): any {
    if (this.isRecordCreateIntent(userMessage)) return decision;

    const targetCreateTool = this.findCreateToolForRequestedTarget(
      userMessage,
      availableTools,
    );
    if (!targetCreateTool?.name) return decision;
    if (!decision || decision.tools || decision.tool === targetCreateTool.name) {
      return decision;
    }

    const selectedToolName = String(decision.tool || '').toLowerCase();
    if (!this.isMutationTool(selectedToolName)) return decision;

    console.log(
      `Create intent target detected; replacing ${decision.tool} with ${targetCreateTool.name}`,
    );

    return {
      tools: [
        ...this.buildLookupToolsForCreateTool(
          targetCreateTool,
          decision.parameters || {},
          userMessage,
          [],
        ),
        {
          tool: targetCreateTool.name,
          parameters: this.buildCreateParamsForTargetTool(
            decision.parameters || {},
            userMessage,
            targetCreateTool,
          ),
        },
      ],
    };
  }

  protected repairUpdateTargetToolSelection(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
    availableTools: any[] = [],
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;
    if (this.getRequestedMutationPrefix(userMessage) !== 'update') return tools;

    const targetUpdateTool = this.findMutationToolForRequestedEntity(
      'update',
      userMessage,
      availableTools,
    );
    if (!targetUpdateTool?.name) return tools;

    const targetToolName = String(targetUpdateTool.name);
    const selectedMutation = tools.find((entry) =>
      String(entry?.tool || '').toLowerCase().startsWith('update'),
    );
    if (
      !selectedMutation ||
      this.normalizeToolName(String(selectedMutation.tool || '')) ===
        this.normalizeToolName(targetToolName)
    ) {
      return tools;
    }

    const selectedTool = availableTools.find(
      (tool) =>
        this.normalizeToolName(String(tool?.name || '')) ===
        this.normalizeToolName(String(selectedMutation.tool || '')),
    );
    const previousLookupSearch = this.findPreviousLookupSearch(tools);
    const lookupToolsToDrop = new Set(
      this.getLookupToolsForIdParams(selectedTool).map((name) =>
        this.normalizeToolName(name),
      ),
    );
    const targetLookupTools = this.buildIdLookupToolsForMutation(
      targetUpdateTool,
      previousLookupSearch,
      userMessage,
    );
    const targetLookupNames = new Set(
      targetLookupTools.map((entry) => this.normalizeToolName(entry.tool)),
    );

    console.log(
      `Update intent target detected; replacing ${selectedMutation.tool} with ${targetToolName}`,
    );

    const withoutWrongTools = tools.filter((entry) => {
      const name = this.normalizeToolName(String(entry?.tool || ''));
      if (name === this.normalizeToolName(String(selectedMutation.tool || ''))) {
        return false;
      }

      return !lookupToolsToDrop.has(name);
    });
    const alreadyHasTargetLookup = withoutWrongTools.some((entry) =>
      targetLookupNames.has(this.normalizeToolName(String(entry?.tool || ''))),
    );

    return [
      ...(alreadyHasTargetLookup ? [] : targetLookupTools),
      ...withoutWrongTools,
      {
        tool: targetToolName,
        parameters: this.buildUpdateParamsForTargetTool(
          selectedMutation.parameters || {},
          userMessage,
          targetUpdateTool,
        ),
      },
    ];
  }

  protected repairDuplicateTargetToolSelection(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
    availableTools: any[] = [],
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;
    if (this.getRequestedMutationPrefix(userMessage) !== 'duplicate') {
      return tools;
    }

    const targetDuplicateTool = this.findMutationToolForRequestedEntity(
      'duplicate',
      userMessage,
      availableTools,
    );
    if (!targetDuplicateTool?.name) return tools;

    const targetToolName = String(targetDuplicateTool.name);
    const targetToolNameNormalized = this.normalizeToolName(targetToolName);
    const selectedWrongMutation = tools.find((entry) => {
      const normalizedName = this.normalizeToolName(String(entry?.tool || ''));
      return (
        this.isMutationTool(String(entry?.tool || '')) &&
        normalizedName !== targetToolNameNormalized
      );
    });

    if (!selectedWrongMutation) {
      return tools.some(
        (entry) =>
          this.normalizeToolName(String(entry?.tool || '')) ===
          targetToolNameNormalized,
      )
        ? tools
        : [
            ...tools,
            {
              tool: targetToolName,
              parameters: this.buildDuplicateParamsForTargetTool(
                {},
                targetDuplicateTool,
              ),
            },
          ];
    }

    const selectedTool = availableTools.find(
      (tool) =>
        this.normalizeToolName(String(tool?.name || '')) ===
        this.normalizeToolName(String(selectedWrongMutation.tool || '')),
    );
    const previousLookupSearch = this.findPreviousLookupSearch(tools);
    const lookupToolsToDrop = new Set(
      this.getLookupToolsForIdParams(selectedTool).map((name) =>
        this.normalizeToolName(name),
      ),
    );
    const targetLookupTools = this.buildIdLookupToolsForMutation(
      targetDuplicateTool,
      previousLookupSearch,
      userMessage,
    );
    const targetLookupNames = new Set(
      targetLookupTools.map((entry) => this.normalizeToolName(entry.tool)),
    );

    console.log(
      `Duplicate intent target detected; replacing ${selectedWrongMutation.tool} with ${targetToolName}`,
    );

    const withoutWrongTools = tools.filter((entry) => {
      const name = this.normalizeToolName(String(entry?.tool || ''));
      if (name === this.normalizeToolName(String(selectedWrongMutation.tool || ''))) {
        return false;
      }

      return !lookupToolsToDrop.has(name);
    });
    const alreadyHasTargetLookup = withoutWrongTools.some((entry) =>
      targetLookupNames.has(this.normalizeToolName(String(entry?.tool || ''))),
    );
    const alreadyHasTargetDuplicate = withoutWrongTools.some(
      (entry) =>
        this.normalizeToolName(String(entry?.tool || '')) ===
        targetToolNameNormalized,
    );

    return [
      ...(alreadyHasTargetLookup ? [] : targetLookupTools),
      ...withoutWrongTools,
      ...(alreadyHasTargetDuplicate
        ? []
        : [
            {
              tool: targetToolName,
              parameters: this.buildDuplicateParamsForTargetTool(
                selectedWrongMutation.parameters || {},
                targetDuplicateTool,
              ),
            },
          ]),
    ];
  }

  protected repairSingleDuplicateTargetToolSelection(
    decision: any,
    userMessage: string,
    availableTools: any[] = [],
  ): any {
    if (this.getRequestedMutationPrefix(userMessage) !== 'duplicate') {
      return decision;
    }
    if (!decision || decision.tools) return decision;

    const targetDuplicateTool = this.findMutationToolForRequestedEntity(
      'duplicate',
      userMessage,
      availableTools,
    );
    if (!targetDuplicateTool?.name || decision.tool === targetDuplicateTool.name) {
      return decision;
    }

    const selectedToolName = String(decision.tool || '');
    if (!this.isMutationTool(selectedToolName)) return decision;

    console.log(
      `Duplicate intent target detected; replacing ${decision.tool} with ${targetDuplicateTool.name}`,
    );

    return {
      tools: [
        ...this.buildIdLookupToolsForMutation(
          targetDuplicateTool,
          this.extractQuotedText(userMessage) ||
            this.extractExplicitNameValue(userMessage),
          userMessage,
        ),
        {
          tool: targetDuplicateTool.name,
          parameters: this.buildDuplicateParamsForTargetTool(
            decision.parameters || {},
            targetDuplicateTool,
          ),
        },
      ],
    };
  }

  protected repairUnavailableFinalAnswerToolSelection(
    decision: any,
    userMessage: string,
    availableTools: any[] = [],
  ): any {
    if (!decision || decision.tools || decision.tool !== 'final_answer') {
      return decision;
    }

    const text = String(decision.parameters?.text || '').trim();
    const normalizedText = this.normalizeSearchText(text).replace(
      /[^a-z0-9]+$/g,
      '',
    );
    if (normalizedText !== 'nu ai acces la acest modul') {
      return decision;
    }

    const mutationPrefix = this.getRequestedMutationPrefix(userMessage);
    if (mutationPrefix) {
      const mutationTool = this.findMutationToolForRequestedEntity(
        mutationPrefix,
        userMessage,
        availableTools,
      );
      if (mutationTool?.name) {
        const lookupSearch =
          this.extractQuotedText(userMessage) ||
          this.extractExplicitNameValue(userMessage) ||
          this.extractLookupSearchFromMutationMessage(userMessage);
        const lookupTools = this.buildIdLookupToolsForMutation(
          mutationTool,
          lookupSearch,
          userMessage,
        );

        console.log(
          `Available module mutation intent detected; replacing access-denied final_answer with ${mutationTool.name}`,
        );

        return {
          tools: [
            ...lookupTools,
            {
              tool: mutationTool.name,
              parameters: { id: null },
            },
          ],
        };
      }
    }

    const readTool = this.findReadToolForRequestedModule(
      userMessage,
      availableTools,
    );
    if (!readTool?.name) return decision;

    console.log(
      `Available module read intent detected; replacing access-denied final_answer with ${readTool.name}`,
    );

    return {
      tool: readTool.name,
      parameters: {},
    };
  }

  protected appendInferredAssignmentMutationTools(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;

    const hasMutation = tools.some((entry) =>
      this.isMutationTool(String(entry?.tool || '')),
    );
    if (hasMutation || !this.isAssignmentIntent(userMessage)) return tools;

    const selectedToolNames = new Set(
      tools.map((entry) => String(entry?.tool || '').toLowerCase()),
    );

    const inferredUpdateTool = selectedToolNames.has('getevents')
      ? 'updateEvent'
      : selectedToolNames.has('gettasks')
        ? 'updateTask'
        : selectedToolNames.has('gettickets')
          ? 'updateTicket'
          : null;

    if (!inferredUpdateTool) return tools;

    if (
      tools.some(
        (entry) =>
          String(entry?.tool || '').toLowerCase() ===
          inferredUpdateTool.toLowerCase(),
      )
    ) {
      return tools;
    }

    console.log(
      `Assignment intent detected with lookup-only plan; appending ${inferredUpdateTool}`,
    );

    return [
      ...tools,
      {
        tool: inferredUpdateTool,
        parameters: { id: null, assignedToUserId: null },
      },
    ];
  }

  protected appendInferredArchiveRequestMutationTools(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;

    if (!this.isArchiveRequestIntent(userMessage)) return tools;

    const normalizedTools = this.removeAccidentalToolsForArchiveRequest(tools);
    const selectedToolNames = new Set(
      normalizedTools.map((entry) => String(entry?.tool || '').toLowerCase()),
    );
    if (selectedToolNames.has('createarchiverequest')) return normalizedTools;

    console.log(
      'Archive request intent detected; appending createArchiveRequest',
    );

    return [
      ...normalizedTools,
      {
        tool: 'createArchiveRequest',
        parameters: {},
      },
    ];
  }

  protected repairSingleArchiveRequestToolSelection(
    decision: any,
    userMessage: string,
  ): any {
    if (!this.isArchiveRequestIntent(userMessage)) return decision;
    if (!decision || decision.tools || decision.tool === 'createArchiveRequest') {
      return decision;
    }

    const selectedToolName = String(decision.tool || '').toLowerCase();
    if (!this.isAccidentalArchiveRequestTool(selectedToolName)) {
      return decision;
    }

    console.log(
      `Archive request intent detected; replacing ${decision.tool} with createArchiveRequest`,
    );

    return {
      tools: [
        {
          tool: 'createArchiveRequest',
          parameters: this.filterArchiveRequestParams(
            decision.parameters || {},
          ),
        },
      ],
    };
  }

  protected repairSingleArchivedDocumentsToolSelection(
    decision: any,
    userMessage: string,
    availableTools: any[] = [],
  ): any {
    if (!decision || decision.tools) return decision;

    const selectedToolName = String(decision.tool || '').toLowerCase();
    if (
      !new Set(['getarchiverecords', 'getarchives', 'getarchiverequests']).has(
        selectedToolName,
      )
    ) {
      return decision;
    }

    const normalized = this.normalizeSearchText(String(userMessage || ''));
    const requestsDocuments =
      /\b(document|documents|documente|documentele|documentul|documentului)\b/.test(
        normalized,
      );
    const requestsArchived =
      /\b(archived|arhivat|arhivata|arhivate|arhivati)\b/.test(normalized);
    const getDocumentsTool = availableTools.find(
      (tool) => String(tool?.name || '') === 'getDocuments',
    );

    if (!requestsDocuments || !requestsArchived || !getDocumentsTool) {
      return decision;
    }

    console.log(
      `Archived documents intent detected; replacing ${decision.tool} with getDocuments`,
    );

    return {
      tool: 'getDocuments',
      parameters: {
        ...(decision.parameters || {}),
        status: 'ARCHIVED',
      },
    };
  }

  protected appendInferredAttachedFileUploadTools(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;
    if (!this.isAttachedFileAddIntent(userMessage)) return tools;

    const uploadedFileId = this.extractUploadedFileIdFromMessage(userMessage);
    if (!uploadedFileId) return tools;

    const normalizedTools = this.removeAccidentalToolsForAttachmentUpload(
      tools,
      userMessage,
    );
    const selectedToolNames = new Set(
      normalizedTools.map((entry) => String(entry?.tool || '').toLowerCase()),
    );
    const folderName = this.extractTargetFolderName(userMessage);
    const spaceName = this.extractTargetSpaceName(userMessage);
    const parameters: Record<string, any> = { existingFileId: uploadedFileId };
    if (folderName) parameters.folderId = folderName;
    if (spaceName) parameters.spaceId = spaceName;

    if (selectedToolNames.has('uploadfile')) {
      return normalizedTools.map((entry) => {
        if (String(entry?.tool || '').toLowerCase() !== 'uploadfile') {
          return entry;
        }

        return {
          ...entry,
          parameters: {
            ...(entry.parameters || {}),
            ...parameters,
          },
        };
      });
    }

    return [
      ...normalizedTools,
      {
        tool: 'uploadFile',
        parameters,
      },
    ];
  }

  protected appendInferredRegistryRecordsReadTools(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;
    if (!this.isRegistryRecordsReadIntent(userMessage)) return tools;

    const selectedToolNames = new Set(
      tools.map((entry) => String(entry?.tool || '').toLowerCase()),
    );
    if (selectedToolNames.has('getregistryrecords')) return tools;
    if (!selectedToolNames.has('getregisters')) return tools;

    console.log(
      'Registry records read intent detected with register lookup-only plan; appending getRegistryRecords',
    );

    return [
      ...tools,
      {
        tool: 'getRegistryRecords',
        parameters: { registerId: null },
      },
    ];
  }

  protected insertLookupBeforeCreateTools(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage = '',
    availableTools: any[] = [],
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;

    const toolByName = new Map(
      availableTools.map((tool) => [
        this.normalizeToolName(String(tool?.name || '')),
        tool,
      ]),
    );
    const normalizedTools = [...tools];

    for (let i = 0; i < normalizedTools.length; i++) {
      const entry = normalizedTools[i];
      const toolName = String(entry?.tool || '');
      if (!toolName.toLowerCase().startsWith('create')) continue;

      const tool = toolByName.get(this.normalizeToolName(toolName));
      if (!tool?.parameters) continue;

      const lookupInsertions = this.buildLookupToolsForCreateTool(
        tool,
        entry.parameters || {},
        userMessage,
        normalizedTools.slice(0, i),
      );
      if (lookupInsertions.length === 0) continue;

      console.log(
        `Inserting lookup tools before ${tool.name}: ${lookupInsertions.map((lookup) => lookup.tool).join(', ')}`,
      );

      normalizedTools.splice(i, 0, ...lookupInsertions);
      i += lookupInsertions.length;
    }

    return normalizedTools;
  }

  private buildLookupToolsForCreateTool(
    tool: any,
    params: Record<string, any>,
    userMessage: string,
    previousTools: Array<{ tool?: string }>,
  ): Array<{ tool: string; parameters: Record<string, any> }> {
    const lookups: Array<{ tool: string; parameters: Record<string, any> }> = [];
    const existingLookupNames = new Set(
      previousTools.map((entry) =>
        this.normalizeToolName(String(entry?.tool || '')),
      ),
    );

    for (const [paramName, definition] of Object.entries(
      tool?.parameters || {},
    ) as Array<[string, any]>) {
      if (this.hasUsableParamValue(params[paramName])) continue;

      const lookupTool = definition?.lookup?.tool;
      if (!lookupTool) continue;
      if (existingLookupNames.has(this.normalizeToolName(lookupTool))) continue;

      const lookupSearch = this.extractLookupSearchForParam(
        paramName,
        userMessage,
      );
      if (!lookupSearch) continue;

      lookups.push({
        tool: lookupTool,
        parameters: {
          [definition?.lookup?.queryParam || 'search']: lookupSearch,
        },
      });
      existingLookupNames.add(this.normalizeToolName(lookupTool));
    }

    return lookups;
  }

  private extractLookupSearchForParam(
    paramName: string,
    userMessage: string,
  ): string | undefined {
    const normalizedParam = this.normalizeSearchText(paramName);
    if (normalizedParam.includes('type')) {
      return this.extractTypeSearch(userMessage);
    }

    return undefined;
  }

  protected insertLookupBeforeCreateArchiveRequest(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage = '',
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;

    for (let i = 0; i < tools.length; i++) {
      const name = String(tools[i]?.tool || '').toLowerCase();
      if (name === 'createarchiverequest') {
        const before = tools
          .slice(0, i)
          .map((tool) => String(tool?.tool || '').toLowerCase());
        const insertions: Array<{
          tool: string;
          parameters: Record<string, any>;
        }> = [];
        const archiveSearch =
          this.extractArchiveSearch(userMessage) ||
          this.extractNamedValueAfterEntity(userMessage, [
            'arhiva',
            'archive',
          ]) || undefined;
        const categorySearch =
          this.extractArchiveCategorySearch(userMessage) ||
          this.extractNamedValueAfterEntity(userMessage, [
            'categoria',
            'categorie',
            'category',
          ]) || undefined;

        if (!before.includes('getarchives')) {
          insertions.push({
            tool: 'getArchives',
            parameters: archiveSearch ? { search: archiveSearch } : {},
          });
        }
        if (!before.includes('getarchivecategories')) {
          insertions.push({
            tool: 'getArchiveCategories',
            parameters: categorySearch ? { search: categorySearch } : {},
          });
        }

        if (insertions.length > 0) {
          console.log(
            `⚙️ Inserting archive lookup tools before createArchiveRequest: ${insertions.map((tool) => tool.tool).join(', ')}`,
          );
          return [...tools.slice(0, i), ...insertions, ...tools.slice(i)];
        }
      }
    }

    return tools;
  }

  protected extractNamedValueAfterEntity(
    message: string,
    entityAliases: string[],
  ): string | undefined {
    const aliasPattern = entityAliases
      .map((alias) => this.escapeRegExp(alias))
      .join('|');
    const pattern = new RegExp(
      `(?:pentru|in|în|la|din|from)?\\s*(?:${aliasPattern})\\s+(.+?)(?:\\s+(?:(?:si|și|and)\\s+)?(?:categoria|categorie|category)\\s+|$)`,
      'gi',
    );
    const matches = Array.from(String(message || '').matchAll(pattern));
    let value = '';
    for (const match of matches) {
      const candidate = match?.[1] ? this.cleanRequiredParamText(match[1]) : '';
      if (candidate) value = candidate;
    }
    value = value
      .split(
        /\s*,?\s*(?:adauga|adaugă|incarca|încarcă|upload|copy|copiaza|copiază)\s+(?:fisierul|fi.?ierul|file|attachment|atasat|ata.?at)\b|\s+(?:cu|with)\s+(?:fisierul|fi.?ierul|file|attachment|atasat|ata.?at)\b|\s+attached\s+files\b/i,
      )[0]
      .trim();
    value = value
      .replace(/\s+(?:cu|with)$/i, '')
      .replace(/\s+(?:cu|with)\s+(?:categoria|categorie|category)\b.*$/i, '')
      .trim();
    const repeatedEntityPattern = new RegExp(
      `^(?:pentru|in|ÃƒÂ®n|în|la|din|from)\\s+(?:${aliasPattern})\\s+`,
      'i',
    );
    value = value.replace(repeatedEntityPattern, '').trim();

    return value || undefined;
  }

  protected extractArchiveSearch(message: string): string | undefined {
    const pattern =
      /\b(?:pentru|in|în|la|din|from)?\s*(?:arhiva|archive)\s+(.+?)(?=$|\s+(?:cu|with|si|și|and)\s+(?:categoria|categorie|category)\b|\s+attached\s+files\b)/gi;
    const matches = Array.from(String(message || '').matchAll(pattern));
    let value = '';

    for (const match of matches) {
      const candidate = match?.[1] ? this.cleanArchiveLookupText(match[1]) : '';
      if (candidate) value = candidate;
    }

    return value || undefined;
  }

  protected extractArchiveCategorySearch(message: string): string | undefined {
    const pattern =
      /\b(?:cu|with)?\s*(?:categoria|categorie|category)\s+(.+?)(?=$|\s+(?:pentru|in|în|la|din|from)\s+(?:arhiva|archive)\b|\s+attached\s+files\b)/gi;
    const matches = Array.from(String(message || '').matchAll(pattern));
    let value = '';

    for (const match of matches) {
      const candidate = match?.[1] ? this.cleanArchiveLookupText(match[1]) : '';
      if (candidate) value = candidate;
    }

    return value || undefined;
  }

  private cleanArchiveLookupText(value: string): string {
    return this.cleanRequiredParamText(value)
      .replace(
        /\s*,?\s*(?:adauga|adaugă|incarca|încarcă|upload|copy|copiaza|copiază)\s+(?:fisierul|fi.?ierul|file|attachment|atasat|ata.?at)\b.*$/i,
        '',
      )
      .replace(
        /\s+(?:cu|with)\s+(?:fisierul|fi.?ierul|file|attachment|atasat|ata.?at)\b.*$/i,
        '',
      )
      .replace(/\s+attached\s+files\b.*$/i, '')
      .replace(/^(?:pentru|in|în|la|din|from)\s+(?:arhiva|archive)\s+/i, '')
      .replace(/\s+(?:cu|with)$/i, '')
      .trim();
  }

  protected extractLookupEntityQuery(
    paramName: string,
    userMessage: string,
  ): string | undefined {
    const normalizedParam = this.normalizeSearchText(paramName);

    if (normalizedParam === 'documenttypeid') {
      return this.extractTypeSearch(userMessage);
    }

    if (normalizedParam === 'archiveid') {
      return (
        this.extractArchiveSearch(userMessage) ||
        this.extractNamedValueAfterEntity(userMessage, [
          'arhiva',
          'archive',
        ])
      );
    }

    if (normalizedParam === 'categoryid') {
      return (
        this.extractArchiveCategorySearch(userMessage) ||
        this.extractNamedValueAfterEntity(userMessage, [
          'categoria',
          'categorie',
          'category',
        ])
      );
    }

    if (normalizedParam === 'registerid') {
      return this.extractRegisterSearch(userMessage);
    }

    return undefined;
  }

  protected extractRegisterSearch(message: string): string | undefined {
    const pattern =
      /\b(?:pentru\s+)?(?:registrul|registru|register)\b(?!\s+de\s+tip(?:ul)?\b)\s+(.+?)(?=$|\s*,|\s+de\s+tip(?:ul)?\b|\s+(?:cu|with)\s+(?:numele|name)\b|\s+(?:si|și|È™i|and)\b)/gi;
    const matches = Array.from(String(message || '').matchAll(pattern));
    let value = '';

    for (const match of matches) {
      const candidate = match?.[1] ? this.cleanRequiredParamText(match[1]) : '';
      if (candidate) value = candidate;
    }

    return value || undefined;
  }

  private getRequestedMutationPrefix(message: string): string | null {
    const normalized = this.normalizeSearchText(String(message || ''));
    if (/\b(duplicate|duplica|duplicare|copiaza|copia)\b/.test(normalized)) {
      return 'duplicate';
    }
    if (/\b(delete|remove|sterge|elimina)\b/.test(normalized)) {
      return 'delete';
    }
    if (
      /\b(update|edit|change|modify|rename|modifica|editeaza|schimba|actualizeaza|redenume)\b/.test(
        normalized,
      )
    ) {
      return 'update';
    }

    return null;
  }

  private extractGenericUpdateParams(
    message: string,
    tool: any,
  ): Record<string, any> {
    const params: Record<string, any> = {};
    for (const [name, definition] of Object.entries(tool?.parameters || {}) as Array<
      [string, any]
    >) {
      if (name === 'id' || name.endsWith('Id')) continue;
      if (String(definition?.type || '').toLowerCase() !== 'string') continue;

      const value = this.extractUpdateValueForParam(name, message);
      if (this.hasUsableParamValue(value)) {
        params[name] = value;
      }
    }

    return params;
  }

  private extractUpdateValueForParam(
    paramName: string,
    message: string,
  ): string | undefined {
    const normalizedParam = this.normalizeSearchText(paramName);
    const aliasGroups: string[][] = [
      ['content', 'body', 'description'].includes(normalizedParam)
        ? [
            'content',
            'description',
            'body',
            'continut',
            'continutul',
            'descriere',
            'descrierea',
          ]
        : [],
      ['title', 'name', 'subject'].includes(normalizedParam)
        ? ['title', 'name', 'subject', 'titlu', 'titlul', 'nume', 'numele']
        : [],
      [normalizedParam],
    ];

    for (const aliases of aliasGroups) {
      if (aliases.length === 0) continue;
      const aliasPattern = [...aliases]
        .sort((left, right) => right.length - left.length)
        .map((alias) => this.escapeRegExp(alias))
        .join('|');
      const pattern = new RegExp(
        `\\b(?:cu\\s+)?(?:${aliasPattern})\\s*[:=]?\\s*(.+)$`,
        'i',
      );
      const match = String(message || '').match(pattern);
      const value = match?.[1]
        ? this.cleanRequiredParamText(match[1]).replace(
            /^["“”'‘’]|["“”'‘’]$/g,
            '',
          )
        : '';
      if (value) return value;
    }

    return undefined;
  }

  private isRecordCreateIntent(message: string): boolean {
    const normalized = this.normalizeSearchText(String(message || ''));
    return (
      /\b(create|add|new|creeaza|adauga)\b/.test(normalized) &&
      /\b(record|records|entry|entries|inregistrare|inregistrari|inregistre)\b/.test(
        normalized,
      )
    );
  }

  private findCreateToolForRequestedTarget(
    message: string,
    availableTools: any[] = [],
  ): any | null {
    const normalized = this.normalizeSearchText(String(message || ''));
    if (!/\b(create|add|new|creeaza|adauga)\b/.test(normalized)) return null;

    const objectTokens = this.extractCreateObjectTokens(message);
    const rankedModules = new Map<string, { module: string; index: number }>();

    for (const tool of availableTools) {
      const moduleName = String(tool?.module || '');
      if (!moduleName) continue;

      for (const alias of this.getToolAliases(tool)) {
        const normalizedAlias = this.normalizeSearchText(alias);
        const match = new RegExp(
          `(^|[^a-z0-9])${this.escapeRegExp(normalizedAlias)}([^a-z0-9]|$)`,
        ).exec(normalized);
        if (!match) continue;

        const index = match.index + match[1].length;
        const existing = rankedModules.get(moduleName);
        if (!existing || index < existing.index) {
          rankedModules.set(moduleName, { module: moduleName, index });
        }
      }
    }

    const targetModule = Array.from(rankedModules.values()).sort(
      (left, right) => left.index - right.index,
    )[0]?.module;
    if (!targetModule) return null;

    return this.findBestCreateToolForModule(
      targetModule,
      availableTools,
      objectTokens,
    );
  }

  private findBestCreateToolForModule(
    moduleName: string,
    availableTools: any[] = [],
    objectTokens: string[] = [],
  ): any | null {
    const createTools = availableTools.filter((tool) => {
      const toolName = String(tool?.name || '').toLowerCase();
      return tool?.module === moduleName && toolName.startsWith('create');
    });
    if (createTools.length === 0) return null;
    if (createTools.length === 1) return createTools[0];

    const scoredByObject = createTools
      .map((tool, index) => ({
        tool,
        index,
        score: this.scoreToolEntityAgainstObject(tool, objectTokens),
      }))
      .filter((candidate) => candidate.score > 0.55)
      .sort(
        (left, right) => right.score - left.score || left.index - right.index,
      );
    if (scoredByObject[0]?.tool) return scoredByObject[0].tool;

    const normalizedModule = this.normalizeSearchText(moduleName);
    const exactNames = this.getExactCreateToolNamesForModule(normalizedModule);
    return (
      createTools.find((tool) =>
        exactNames.has(this.normalizeToolName(String(tool?.name || ''))),
      ) ||
      createTools.find(
        (tool) =>
          !this.normalizeToolName(String(tool?.name || '')).includes('record'),
      ) ||
      createTools[0]
    );
  }

  private getExactCreateToolNamesForModule(
    normalizedModule: string,
  ): Set<string> {
    const moduleCreateName = `create${normalizedModule}`.replace(
      /[^a-z0-9]/g,
      '',
    );
    const names = new Set([moduleCreateName]);

    return names;
  }

  private findMutationToolForRequestedEntity(
    mutationPrefix: string,
    message: string,
    availableTools: any[] = [],
  ): any | null {
    const objectTokens = this.extractMutationObjectTokens(message);
    if (objectTokens.length === 0) return null;

    const candidates = availableTools
      .filter((tool) =>
        String(tool?.name || '')
          .toLowerCase()
          .startsWith(mutationPrefix.toLowerCase()),
      )
      .map((tool, index) => ({
        tool,
        index,
        score: this.scoreToolEntityAgainstObject(tool, objectTokens),
      }))
      .filter((candidate) => candidate.score > 0.55)
      .sort(
        (left, right) => right.score - left.score || left.index - right.index,
      );

    return candidates[0]?.tool || null;
  }

  private findReadToolForRequestedModule(
    message: string,
    availableTools: any[] = [],
  ): any | null {
    const normalized = this.normalizeSearchText(String(message || ''));
    if (
      !/\b(care|ce|cate|cat|lista|listeaza|arata|afiseaza|vezi|show|list|get|find|search|how many)\b/.test(
        normalized,
      )
    ) {
      return null;
    }

    const targetModule = this.findMentionedModule(message, availableTools);
    if (!targetModule) return null;

    const readTools = availableTools.filter((tool) => {
      const name = String(tool?.name || '');
      return (
        tool?.module === targetModule &&
        /^(get|list|search|find)/i.test(name)
      );
    });
    if (readTools.length === 0) return null;

    return readTools
      .map((tool, index) => ({
        tool,
        index,
        score: this.scoreReadToolCandidate(tool),
      }))
      .sort(
        (left, right) => right.score - left.score || left.index - right.index,
      )[0].tool;
  }

  private findMentionedModule(
    message: string,
    availableTools: any[] = [],
  ): string | null {
    const normalized = this.normalizeSearchText(String(message || ''));
    const matches: Array<{ module: string; index: number }> = [];

    for (const tool of availableTools) {
      const moduleName = String(tool?.module || '');
      if (!moduleName) continue;

      for (const alias of this.getToolAliases(tool)) {
        const normalizedAlias = this.normalizeSearchText(alias);
        const match = this.matchModuleAlias(normalized, normalizedAlias);
        if (!match) continue;

        matches.push({
          module: moduleName,
          index: match.index + match[1].length,
        });
        break;
      }
    }

    return (
      matches.sort((left, right) => left.index - right.index)[0]?.module ||
      null
    );
  }

  private matchModuleAlias(
    normalizedMessage: string,
    normalizedAlias: string,
  ): RegExpExecArray | null {
    const exactMatch = new RegExp(
      `(^|[^a-z0-9])${this.escapeRegExp(normalizedAlias)}([^a-z0-9]|$)`,
    ).exec(normalizedMessage);
    if (exactMatch) return exactMatch;

    if (normalizedAlias.length < 5) return null;

    return new RegExp(
      `(^|[^a-z0-9])${this.escapeRegExp(normalizedAlias)}[a-z0-9]*([^a-z0-9]|$)`,
    ).exec(normalizedMessage);
  }

  private scoreReadToolCandidate(tool: any): number {
    const name = String(tool?.name || '');
    let score = 0;

    if (/^get/i.test(name)) score += 10;
    if (/^(list|search|find)/i.test(name)) score += 8;
    if (/byid$/i.test(name) || /recordbyid$/i.test(name)) score -= 30;
    if (/record/i.test(name)) score -= 5;

    const normalizedName = this.normalizeToolName(name);
    const normalizedModule = this.normalizeToolName(String(tool?.module || ''));
    if (normalizedName === `get${normalizedModule}`) score += 20;
    if (normalizedName.includes(normalizedModule)) score += 5;

    return score;
  }

  private buildUpdateParamsForTargetTool(
    originalParams: Record<string, any>,
    userMessage: string,
    tool: any,
  ): Record<string, any> {
    const params: Record<string, any> = { id: null };
    const targetParamNames = new Set(Object.keys(tool?.parameters || {}));

    for (const [paramName, value] of Object.entries(originalParams || {})) {
      if (!targetParamNames.has(paramName)) continue;
      params[paramName] = value;
    }

    return {
      ...params,
      ...this.extractGenericUpdateParams(userMessage, tool),
    };
  }

  private buildDuplicateParamsForTargetTool(
    originalParams: Record<string, any>,
    tool: any,
  ): Record<string, any> {
    const params: Record<string, any> = {};
    const targetParamNames = new Set(Object.keys(tool?.parameters || {}));

    for (const [paramName, value] of Object.entries(originalParams || {})) {
      if (!targetParamNames.has(paramName)) continue;
      params[paramName] = value;
    }

    for (const [paramName, definition] of Object.entries(
      tool?.parameters || {},
    ) as Array<[string, any]>) {
      if (
        (paramName === 'id' || paramName.endsWith('Id')) &&
        !this.hasUsableParamValue(params[paramName])
      ) {
        params[paramName] = definition?.lookup?.queryValue || null;
      }
    }

    return params;
  }

  private buildCreateParamsForTargetTool(
    originalParams: Record<string, any>,
    userMessage: string,
    tool: any,
  ): Record<string, any> {
    const params: Record<string, any> = { ...(tool?.defaultParams || {}) };
    const targetParamNames = new Set(Object.keys(tool?.parameters || {}));
    const explicitName =
      this.extractQuotedText(userMessage) ||
      this.extractExplicitNameValue(userMessage);

    for (const [paramName, value] of Object.entries(originalParams || {})) {
      if (!targetParamNames.has(paramName)) continue;
      params[paramName] = value;
    }

    if (targetParamNames.has('name') && explicitName) {
      params.name = explicitName;
    }

    for (const [paramName, definition] of Object.entries(
      tool?.parameters || {},
    ) as Array<[string, any]>) {
      if (
        String(paramName).endsWith('Id') &&
        definition?.lookup?.tool &&
        !this.hasUsableParamValue(params[paramName])
      ) {
        params[paramName] = null;
      }
    }

    return params;
  }

  private extractTypeSearch(message: string): string | undefined {
    const normalized = this.normalizeSearchText(String(message || ''));
    const match = normalized.match(
      /\b(?:de\s+)?tip(?:ul)?\s+(.+?)(?=\s+(?:si|și|cu|and|with)\s+(?:numele|name)\b|\s+numit\b|\s+named\b|$)/i,
    );
    const value = match?.[1] ? this.cleanRequiredParamText(match[1]) : '';
    return value || undefined;
  }

  private buildIdLookupToolsForMutation(
    tool: any,
    lookupSearch?: string,
    userMessage = '',
  ): Array<{ tool: string; parameters: Record<string, any> }> {
    if (!lookupSearch) return [];

    const normalizedLookupSearch =
      this.removeRequestedEntityFromLookupSearch(
        lookupSearch,
        tool,
        userMessage,
      ) || lookupSearch;
    const idLookups = this.getLookupToolsForIdParams(tool);
    return idLookups.map((lookupTool) => ({
      tool: lookupTool,
      parameters: { search: normalizedLookupSearch },
    }));
  }

  private getLookupToolsForIdParams(tool: any): string[] {
    if (!tool?.parameters) return [];

    return Object.entries(tool.parameters)
      .filter(
        ([paramName, definition]: [string, any]) =>
          (paramName === 'id' || paramName.endsWith('Id')) &&
          definition?.lookup?.tool,
      )
      .map(([, definition]: [string, any]) => String(definition.lookup.tool));
  }

  private findPreviousLookupSearch(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
  ): string | undefined {
    for (const entry of tools) {
      if (!this.isLookupTool(String(entry?.tool || ''))) continue;
      const params = entry.parameters || {};
      const value = params.search || params.name || params.title || params.query;
      if (this.hasUsableParamValue(value)) return String(value);
    }

    return undefined;
  }

  private extractMutationObjectTokens(message: string): string[] {
    const normalized = this.normalizeSearchText(String(message || ''));
    const match = normalized.match(
      /\b(?:delete|remove|sterge|elimina|update|edit|change|modify|rename|modifica|editeaza|schimba|actualizeaza|redenume|duplicate|duplica|duplicare|copiaza|copia)\b\s+(.+?)(?=\s+(?:cu|with|la|in|dupa|dup[ăa])\b|$)/,
    );
    const objectText = match?.[1] || '';
    return objectText
      .split(/[^a-z0-9]+/)
      .map((token) => token.trim())
      .filter((token) => token.length > 2 && !this.isNumericString(token));
  }

  private extractLookupSearchFromMutationMessage(message: string): string | undefined {
    const match = String(message || '').match(
      /\b(?:delete|remove|sterge|elimina|update|edit|change|modify|rename|modifica|editeaza|schimba|actualizeaza|redenume|duplicate|duplica|duplicare|copiaza|copia)\b\s+(.+?)$/i,
    );
    const value = match?.[1] ? this.cleanRequiredParamText(match[1]) : '';
    return value || undefined;
  }

  private extractCreateObjectTokens(message: string): string[] {
    const normalized = this.normalizeSearchText(String(message || ''));
    const match = normalized.match(
      /\b(?:create|add|new|creeaza|adauga)\b\s+(.+?)(?=\s+(?:cu|with|numit|numita|numit[ao]?|named|called|in|în)\b|$)/,
    );
    const objectText = match?.[1] || '';
    return objectText
      .split(/[^a-z0-9]+/)
      .map((token) => token.trim())
      .filter((token) => token.length > 2 && !this.isNumericString(token));
  }

  private removeRequestedEntityFromLookupSearch(
    lookupSearch: string,
    tool: any,
    userMessage: string,
  ): string {
    const entityTokens = this.getToolEntityTokens(String(tool?.name || ''));
    const objectTokensToRemove = new Set(
      this.extractMutationObjectTokens(userMessage).filter((objectToken) =>
        entityTokens.some(
          (entityToken) =>
            this.genericTokenSimilarity(objectToken, entityToken) > 0.55,
        ),
      ),
    );
    if (objectTokensToRemove.size === 0) return lookupSearch;

    const cleaned = String(lookupSearch || '')
      .split(/\s+/)
      .filter((token) => {
        const normalizedToken = this.normalizeSearchText(token).replace(
          /[^a-z0-9]+/g,
          '',
        );
        return !objectTokensToRemove.has(normalizedToken);
      })
      .join(' ')
      .trim();

    return cleaned || lookupSearch;
  }

  private scoreToolEntityAgainstObject(tool: any, objectTokens: string[]): number {
    const entityTokens = [
      ...this.getToolEntityTokens(String(tool?.name || '')),
      ...this.getToolAliases(tool).flatMap((alias) =>
        this.tokenizeForToolSelection(alias),
      ),
    ];
    if (entityTokens.length === 0 || objectTokens.length === 0) return 0;

    return Math.max(
      ...objectTokens.map((objectToken) =>
        Math.max(
          ...entityTokens.map((entityToken) =>
            this.genericTokenSimilarity(objectToken, entityToken),
          ),
        ),
      ),
    );
  }

  private getToolEntityTokens(toolName: string): string[] {
    return this.normalizeSearchText(
      toolName
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/^(create|update|delete|remove|duplicate)\s+/i, ''),
    )
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 2);
  }

  private genericTokenSimilarity(left: string, right: string): number {
    const direct = this.tokenSimilarity(left, right);
    if (direct > 0) return direct;

    const longestCommon = this.longestCommonSubsequenceLength(left, right);
    return longestCommon / Math.max(left.length, right.length);
  }

  private longestCommonSubsequenceLength(left: string, right: string): number {
    const rows = left.length + 1;
    const columns = right.length + 1;
    const table = Array.from({ length: rows }, () => Array(columns).fill(0));

    for (let i = 1; i < rows; i++) {
      for (let j = 1; j < columns; j++) {
        table[i][j] =
          left[i - 1] === right[j - 1]
            ? table[i - 1][j - 1] + 1
            : Math.max(table[i - 1][j], table[i][j - 1]);
      }
    }

    return table[left.length][right.length];
  }

  private extractQuotedText(message: string): string | undefined {
    const match = String(message || '').match(/["“”'‘’]([^"“”'‘’]{1,120})["“”'‘’]/);
    const value = match?.[1] ? this.cleanRequiredParamText(match[1]) : '';
    return value || undefined;
  }

  private extractExplicitNameValue(message: string): string | undefined {
    const patterns = [
      /\b(?:cu\s+)?(?:numele|nume(?!\s+de\b)|name(?!\s+of\b))\s*[:=]?\s+(.+?)$/i,
      /\b(?:numit[ao]?|named|called)\s+(.+?)$/i,
    ];

    for (const pattern of patterns) {
      const match = String(message || '').match(pattern);
      const value = match?.[1] ? this.cleanRequiredParamText(match[1]) : '';
      if (value) return value.length > 120 ? value.slice(0, 120).trim() : value;
    }

    return undefined;
  }

  private buildRepairedRecordCreateParams(
    originalParams: Record<string, any>,
    recordCreateTool: any,
    toolConfigs: Array<{ tool?: string; parameters?: Record<string, any> }>,
  ): Record<string, any> {
    const params: Record<string, any> = {};
    const targetParamNames = new Set(Object.keys(recordCreateTool?.parameters || {}));

    for (const paramName of targetParamNames) {
      if (paramName === 'id') continue;
      if (
        paramName.endsWith('Id') &&
        !this.hasUsableParamValue(originalParams[paramName])
      ) {
        params[paramName] = null;
      }
    }

    for (const [paramName, value] of Object.entries(originalParams)) {
      if (!targetParamNames.has(paramName)) continue;
      if (paramName.endsWith('Id')) {
        params[paramName] = value;
        continue;
      }

      const matchingLookupValue = toolConfigs
        .filter((toolConfig) => this.isLookupTool(String(toolConfig?.tool || '')))
        .map((toolConfig) => toolConfig.parameters?.search)
        .find(
          (searchValue) =>
            typeof searchValue === 'string' &&
            typeof value === 'string' &&
            this.normalizeSearchText(searchValue) ===
              this.normalizeSearchText(value),
        );
      if (matchingLookupValue) continue;

      params[paramName] = value;
    }

    return params;
  }

  private isAssignmentIntent(message: string): boolean {
    const normalized = this.normalizeSearchText(String(message || ''));
    return /\b(assign|asigneaza|atribuie|aloca|set assignee)\b/.test(
      normalized,
    );
  }

  protected isArchiveRequestIntent(message: string): boolean {
    const normalized = this.normalizeSearchText(String(message || ''));
    return (
      /\b(cerere|request)\b/.test(normalized) &&
      /\b(arhiva?|arhive|archive)\b/.test(normalized)
    );
  }

  private removeAccidentalToolsForArchiveRequest(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    const filteredTools = tools
      .filter((entry) => {
        const toolName = String(entry?.tool || '').toLowerCase();
        return !this.isAccidentalArchiveRequestTool(toolName);
      })
      .map((entry) => {
        if (String(entry?.tool || '').toLowerCase() !== 'createarchiverequest') {
          return entry;
        }

        return {
          ...entry,
          parameters: this.filterArchiveRequestParams(entry.parameters || {}),
        };
      });

    if (filteredTools.length !== tools.length) {
      console.log(
        'Archive request intent detected; removing accidental file/document tools from tool plan',
      );
    }

    return filteredTools;
  }

  private isAccidentalArchiveRequestTool(toolName: string): boolean {
    return new Set([
      'copyfile',
      'createdocument',
      'createfilesspace',
      'createfolder',
      'createocr',
      'final_answer',
      'getfilebyid',
      'getfiles',
      'getfilesspacebyid',
      'getfilesspaces',
      'getfolders',
      'getmyprivatefilesspace',
      'processocrfile',
      'uploadfile',
      'updatedocument',
      'updatedocumentstatus',
    ]).has(toolName);
  }

  private filterArchiveRequestParams(
    params: Record<string, any>,
  ): Record<string, any> {
    const allowedParams = new Set([
      'archiveId',
      'categoryId',
      'description',
      'fileId',
      'name',
      'requestDate',
      'title',
    ]);

    return Object.fromEntries(
      Object.entries(params || {}).filter(([key]) => allowedParams.has(key)),
    );
  }

  protected extractUploadedFileIdFromMessage(message: string): number | null {
    const match = String(message || '').match(
      /\b(?:fileId|file id|fisier(?:ul)?|fi.?ier(?:ul)?|attached file)\s*[:#-]?\s*(\d+)\b/i,
    );
    return match ? Number(match[1]) : null;
  }

  private removeAccidentalToolsForAttachmentUpload(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
  ): Array<{ tool?: string; parameters?: Record<string, any> }> {
    const allowFolderCreate = this.isExplicitFolderCreateIntent(userMessage);
    const allowSpaceCreate = this.isExplicitSpaceCreateIntent(userMessage);

    const filteredTools = tools.filter((entry) => {
      const toolName = String(entry?.tool || '').toLowerCase();
      if (toolName === 'final_answer') return false;
      if (!allowFolderCreate && toolName === 'createfolder') return false;
      if (!allowSpaceCreate && toolName === 'createfilesspace') return false;
      return true;
    });
    if (filteredTools.length !== tools.length) {
      console.log(
        'Attached file upload intent detected; removing accidental non-upload tools from tool plan',
      );
    }

    return filteredTools;
  }

  private isExplicitFolderCreateIntent(message: string): boolean {
    const normalized = this.normalizeSearchText(String(message || ''));
    return (
      /\b(create|new|creeaza|adauga|fa|make)\b/.test(normalized) &&
      /\b(folder|dosar)\b/.test(normalized)
    );
  }

  private isExplicitSpaceCreateIntent(message: string): boolean {
    const normalized = this.normalizeSearchText(String(message || ''));
    return (
      /\b(create|new|creeaza|fa|make)\b/.test(normalized) &&
      /\b(space|spatiu|spatiul|spatii)\b/.test(normalized)
    );
  }

  protected isAttachedFileAddIntent(message: string): boolean {
    const normalized = this.normalizeSearchText(String(message || ''));
    return (
      /\b(add|adauga|upload|incarca|copiaza|copy)\b/.test(normalized) &&
      /\b(file|fisier|atasament|attachment)\b/.test(normalized)
    );
  }

  protected extractTargetFolderName(message: string): string | null {
    return (
      this.extractNamedValueAfterEntity(message, ['folder', 'dosar']) || null
    );
  }

  protected extractTargetSpaceName(message: string): string | null {
    return (
      this.extractNamedValueAfterEntity(message, [
        'space',
        'spatiu',
        'spatiul',
        'spațiu',
        'spațiul',
      ]) || null
    );
  }

  private isRegistryRecordsReadIntent(message: string): boolean {
    const normalized = this.normalizeSearchText(String(message || ''));
    return /\b(records?|inregistrari|inregistrarile|inregistrarilor|inregistrile|inregistri)\b/i.test(
      normalized,
    );
  }
}
