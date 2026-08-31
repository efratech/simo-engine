import { LookupAmbiguityError } from './orchestrator-lookup.types';
import { OrchestratorToolPlanHelpers } from './orchestrator-tool-plan.helper';

export abstract class OrchestratorParamResolutionHelpers extends OrchestratorToolPlanHelpers {
  protected resolveParamsFromPreviousToolResults(
    params: Record<string, any>,
    previousToolResults: any[],
    tool?: any,
    userMessage = '',
  ): Record<string, any> {
    const resolved = { ...params };

    for (const [key, value] of Object.entries(resolved)) {
      if (typeof value !== 'string' || !value.includes('.')) continue;

      const resolvedValue = this.resolvePathFromPreviousToolResults(
        value,
        previousToolResults,
      );
      if (resolvedValue === undefined) continue;

      resolved[key] = resolvedValue;
    }

    const idParamNames = new Set(
      [...Object.keys(tool?.parameters || {}), ...Object.keys(resolved)].filter(
        (key) => key === 'id' || key.endsWith('Id'),
      ),
    );

    for (const key of idParamNames) {
      const value = resolved[key];
      if (
        this.hasUsableParamValue(value) &&
        !(
          typeof value === 'string' &&
          !this.isNumericString(value) &&
          tool?.parameters?.[key]?.lookup
        )
      ) {
        continue;
      }

      const lookupResolution = this.findRecordForLookupBackedParam(
        key,
        previousToolResults,
        tool,
      );
      const sourceRecord =
        lookupResolution?.record ||
        this.findSingleRecordForIdParam(
          key,
          previousToolResults,
          userMessage,
          resolved,
          tool,
        );
      if (!sourceRecord?.id) continue;
      if (
        value !== null &&
        value !== undefined &&
        value !== '' &&
        Number(value) === Number(sourceRecord.id)
      ) {
        continue;
      }

      resolved[key] = sourceRecord.id;
      if (lookupResolution?.toolName) {
        console.log(
          `Resolved '${key}' from previous lookup result '${lookupResolution.toolName}' with id=${sourceRecord.id}`,
        );
      }
    }

    return resolved;
  }

  protected async hydrateCreateFormPartnerTypes(
    toolName: string | null,
    params: Record<string, any>,
    previousToolResults: any[],
    availableTools: any[],
    token: string,
  ): Promise<Record<string, any>> {
    if (toolName !== 'createForm') return params;

    const visibility = Array.isArray(params.visibility)
      ? params.visibility.map((value: any) => Number(value))
      : [];
    const needsInternal = visibility.includes(1);
    const needsExternal = visibility.includes(2);

    if (!needsInternal && !needsExternal) return params;

    const existingPartnerTypes = Array.isArray(params.formPartnerType)
      ? params.formPartnerType.filter((value: any) =>
          this.hasUsableParamValue(value),
        )
      : [];
    if (existingPartnerTypes.length > 0) return params;

    let records =
      this.findPartnerTypeRecordsFromPreviousResults(previousToolResults);
    if (records.length === 0) {
      records = await this.fetchPartnerTypeRecordsForCreateForm(
        availableTools,
        token,
      );
    }
    if (records.length === 0) return params;

    const validRecords = records.filter((record) => {
      const allowInternal = !!record.allowInternalUser;
      const allowExternal = !!record.allowExternalUser;

      if (needsInternal && needsExternal) return allowInternal || allowExternal;
      if (needsInternal) return allowInternal;
      return allowExternal;
    });

    const candidateRecords = validRecords.length > 0 ? validRecords : [];
    const selectedIds = candidateRecords
      .map((record) => Number(record?.id))
      .filter((id) => Number.isFinite(id) && id > 0);

    if (selectedIds.length === 0) return params;

    const uniqueIds = Array.from(new Set(selectedIds));

    console.log(
      `Auto-filled createForm.formPartnerType with ${uniqueIds.length} partner type IDs`,
    );

    return {
      ...params,
      formPartnerType: uniqueIds,
    };
  }

  protected async fetchPartnerTypeRecordsForCreateForm(
    availableTools: any[],
    token: string,
  ): Promise<any[]> {
    const partnerTypesTool = availableTools.find(
      (tool) => tool?.name === 'getPartnerTypesForForms',
    );
    if (!partnerTypesTool) return [];

    try {
      const result = await partnerTypesTool.handler(
        { active: true, paginated: true },
        token,
      );
      const records = this.extractRecords(result).filter(
        (record) => record && typeof record === 'object' && 'id' in record,
      );

      if (records.length > 0) {
        console.log(
          `Fetched ${records.length} partner types directly for createForm hydration`,
        );
      }

      return records;
    } catch (error: any) {
      console.warn(
        `Failed to fetch partner types for createForm hydration: ${error.message}`,
      );
      return [];
    }
  }

  protected findPartnerTypeRecordsFromPreviousResults(
    previousToolResults: any[],
  ): any[] {
    for (let i = previousToolResults.length - 1; i >= 0; i--) {
      const toolName = String(
        previousToolResults[i]?.toolName || '',
      ).toLowerCase();
      const records = this.extractRecords(
        previousToolResults[i]?.result,
      ).filter(
        (record) => record && typeof record === 'object' && 'id' in record,
      );
      if (records.length === 0) continue;

      const looksLikePartnerTypeTool =
        toolName.includes('partnertype') ||
        toolName.includes('partner_type') ||
        toolName.includes('partnertypes');
      const looksLikePartnerTypeData = records.some(
        (record) =>
          Object.prototype.hasOwnProperty.call(record, 'allowInternalUser') ||
          Object.prototype.hasOwnProperty.call(record, 'allowExternalUser'),
      );

      if (looksLikePartnerTypeTool || looksLikePartnerTypeData) {
        return records;
      }
    }

    return [];
  }

  protected ensureGeneratedPrefixIsUniqueEnough(
    params: Record<string, any>,
    tool?: any,
    userMessage = '',
  ): Record<string, any> {
    if (!tool?.name?.toLowerCase().startsWith('create')) return params;
    if (!Object.prototype.hasOwnProperty.call(params, 'prefix')) return params;
    if (this.userExplicitlyProvidedPrefix(userMessage)) return params;

    const currentPrefix = String(params.prefix || '')
      .trim()
      .toUpperCase();
    const genericPrefixes = new Set(['RN', 'REG', 'R', 'NEW', 'NOU']);
    if (!genericPrefixes.has(currentPrefix)) return params;

    const namePrefix = this.buildPrefixFromName(params.name);
    const suffix = Date.now().toString(36).slice(-6).toUpperCase();
    const generatedPrefix = `${namePrefix}${suffix}`;

    return {
      ...params,
      prefix: generatedPrefix,
    };
  }

  protected userExplicitlyProvidedPrefix(message: string): boolean {
    return /\b(prefix|prefx|prefixul|prefixu|prefix\s*[:=]|cu\s+prefix|with\s+prefix)\b/i.test(
      message,
    );
  }

  protected userExplicitlyProvidedSpaceId(message: string): boolean {
    return /\b(space\s*id|spaceId|spati(?:u|ul|ului|ile|ilele)?|spați(?:u|ul|ului|ile|ilele)?)\b\s*[:#-]?\s*\d+\b/i.test(
      message,
    );
  }

  protected userExplicitlyProvidedSpaceTarget(message: string): boolean {
    return (
      this.userExplicitlyProvidedSpaceId(message) ||
      !!this.extractTargetSpaceName(message)
    );
  }

  protected buildPrefixFromName(value: any): string {
    const words = String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .match(/[A-Z0-9]+/g);

    const initials = words
      ?.slice(0, 3)
      .map((word) => word[0])
      .join('');

    return initials && initials.length >= 2 ? initials : 'REG';
  }

  protected normalizeParamsFromContext(
    toolName: string | null,
    params: Record<string, any>,
    context?: Record<string, any>,
    userMessage = '',
  ): Record<string, any> {
    const uploadedFiles = Array.isArray(context?.uploadedAttachedFiles)
      ? context.uploadedAttachedFiles
      : [];

    if (uploadedFiles.length === 0) return params;

    const requestedFileName =
      typeof params?.file === 'string'
        ? params.file
        : typeof params?.file?.name === 'string'
          ? params.file.name
          : undefined;
    const matchedFile =
      (requestedFileName
        ? uploadedFiles.find((file: any) => file?.name === requestedFileName)
        : undefined) ?? uploadedFiles[0];

    if (!matchedFile?.fileId) return params;

    if (toolName === 'uploadFile') {
      const normalized: Record<string, any> = {
        ...params,
        existingFileId: matchedFile.fileId,
      };
      delete normalized.file;

      const targetDescription = normalized.folderId
        ? `folder ${normalized.folderId}`
        : normalized.spaceId
          ? `space ${normalized.spaceId}`
          : "the user's private files space";

      console.log(
        `Normalized uploadFile attachment to existing fileId ${matchedFile.fileId}; target will be ${targetDescription}`,
      );

      return normalized;
    }

    if (toolName === 'createOcr') {
      const normalized: Record<string, any> = {
        ...params,
        existingFileId: matchedFile.fileId,
        source: 'MANUAL',
      };
      delete normalized.file;
      delete normalized.fileId;

      console.log(
        `Normalized ${toolName} attachment to existingFileId ${matchedFile.fileId}`,
      );

      return normalized;
    }

    if (
      toolName === 'processOcrFile' ||
      toolName === 'checkExistingOcrForFile'
    ) {
      const normalized: Record<string, any> = {
        ...params,
        fileId: matchedFile.fileId,
      };
      delete normalized.file;
      delete normalized.existingFileId;

      console.log(
        `Normalized ${toolName} attachment to fileId ${matchedFile.fileId}`,
      );

      return normalized;
    }

    if (toolName !== 'createArchiveRequest') return params;

    const normalized: Record<string, any> = {
      ...params,
      fileId: matchedFile.fileId,
    };
    delete normalized.file;

    console.log(
      `Normalized createArchiveRequest attachment to fileId ${matchedFile.fileId}`,
    );

    return normalized;
  }

  protected async fillMissingRequiredParams(
    params: Record<string, any>,
    tool?: any,
    userMessage = '',
    availableTools: any[] = [],
    token = '',
  ): Promise<Record<string, any>> {
    if (!tool?.parameters || tool.name === 'final_answer') return params;

    const resolved = { ...params };
    const missingRequiredParams: string[] = [];

    for (const [name, definition] of Object.entries(tool.parameters) as Array<
      [string, any]
    >) {
      if (
        tool.name === 'uploadFile' &&
        resolved.existingFileId &&
        (name === 'file' || name === 'spaceId')
      ) {
        continue;
      }

      if (
        tool.name === 'publishFormVersion' &&
        name === 'formVersionId' &&
        this.hasUsableParamValue(resolved.formId)
      ) {
        continue;
      }

      if (!definition?.required || this.hasUsableParamValue(resolved[name])) {
        continue;
      }

      const inferredValue = this.inferRequiredParamValue(
        name,
        definition,
        resolved,
        userMessage,
      );

      if (this.hasUsableParamValue(inferredValue)) {
        resolved[name] = inferredValue;
        console.log(
          `Filled missing required parameter '${name}' for tool '${tool.name}'`,
        );
        continue;
      }

      const lookupValue = await this.resolveRequiredParamViaLookup(
        name,
        definition,
        resolved,
        userMessage,
        tool,
        availableTools,
        token,
      );

      if (this.hasUsableParamValue(lookupValue)) {
        resolved[name] = lookupValue;
        console.log(
          `Resolved missing required parameter '${name}' for tool '${tool.name}' via lookup`,
        );
        continue;
      }

      missingRequiredParams.push(name);
    }

    if (missingRequiredParams.length > 0) {
      throw new Error(
        `Missing required parameter(s) for ${tool.name}: ${missingRequiredParams.join(', ')}`,
      );
    }

    return resolved;
  }

  protected async resolveRequiredParamViaLookup(
    paramName: string,
    definition: any,
    currentParams: Record<string, any>,
    userMessage: string,
    tool: any,
    availableTools: any[],
    token: string,
  ): Promise<any> {
    const lookupConfig = this.getLookupConfig(definition, paramName, tool);
    if (!lookupConfig) return undefined;

    const lookupTool = this.findLookupTool(lookupConfig, tool, availableTools);
    if (!lookupTool) return undefined;

    const query = this.extractLookupQuery(
      lookupConfig,
      paramName,
      currentParams,
      userMessage,
      tool,
    );
    if (!query) return undefined;

    const queryParamName = lookupConfig.queryParam || 'search';
    const lookupParams: Record<string, any> = {
      ...(lookupTool.defaultParams ?? {}),
      [queryParamName]: query,
    };

    if (lookupConfig.paginated === false) {
      lookupParams.paginated = false;
    }

    const result = await lookupTool.handler(lookupParams, token);
    const records = this.extractRecords(result).filter(
      (record) => record && typeof record === 'object' && 'id' in record,
    );

    if (records.length === 0) return undefined;

    const chosenRecord = this.selectLookupRecord(
      records,
      query,
      lookupConfig,
      paramName,
      tool,
    );

    if (!chosenRecord) {
      throw new LookupAmbiguityError(
        tool?.name || '',
        paramName,
        query,
        records,
      );
    }

    return this.resolveRecordValue(
      chosenRecord,
      lookupConfig.resultPath || 'id',
    );
  }

  protected async resolveLookupBackedParamValues(
    params: Record<string, any>,
    tool?: any,
    userMessage = '',
    availableTools: any[] = [],
    token = '',
    previousToolResults: any[] = [],
    trustedParamNames: string[] = [],
  ): Promise<Record<string, any>> {
    if (!tool?.parameters || tool.name === 'final_answer') return params;

    const resolved = { ...params };
    const trustedParams = new Set(trustedParamNames);

    for (const [name, definition] of Object.entries(tool.parameters) as Array<
      [string, any]
    >) {
      if (!definition?.lookup) continue;

      const currentValue = resolved[name];
      if (!this.hasUsableParamValue(currentValue)) continue;

      const expectedType = String(definition?.type || '').toLowerCase();
      const shouldResolveStringId =
        expectedType === 'number' &&
        typeof currentValue === 'string' &&
        !this.isNumericString(currentValue);

      const isHallucinatedNumber =
        expectedType === 'number' && typeof currentValue === 'number';

      if (isHallucinatedNumber && trustedParams.has(name)) continue;

      if (!shouldResolveStringId && !isHallucinatedNumber) continue;

      if (
        isHallucinatedNumber &&
        this.isNumericLookupValueFromPreviousResults(
          name,
          currentValue,
          previousToolResults,
          tool,
          userMessage,
          resolved,
        )
      ) {
        continue;
      }

      const lookupValue = await this.resolveRequiredParamViaLookup(
        name,
        definition,
        resolved,
        userMessage,
        tool,
        availableTools,
        token,
      );

      if (this.hasUsableParamValue(lookupValue)) {
        resolved[name] = lookupValue;
        console.log(
          `Resolved lookup-backed parameter '${name}' for tool '${tool.name}' from '${currentValue}'`,
        );
      } else if (isHallucinatedNumber) {
        const lookupConfig = this.getLookupConfig(definition, name, tool);
        const lookupQuery = this.extractLookupQuery(
          lookupConfig,
          name,
          resolved,
          userMessage,
          tool,
        );

        if (lookupQuery) {
          delete resolved[name];
          console.log(
            `Discarded unresolved numeric lookup-backed parameter '${name}' for tool '${tool.name}'`,
          );
        }
      }
    }

    return resolved;
  }

  private isNumericLookupValueFromPreviousResults(
    paramName: string,
    value: number,
    previousToolResults: any[],
    tool: any,
    userMessage: string,
    currentParams: Record<string, any>,
  ): boolean {
    if (!Array.isArray(previousToolResults) || previousToolResults.length === 0) {
      return false;
    }

    const lookupResolution = this.findRecordForLookupBackedParam(
      paramName,
      previousToolResults,
      tool,
    );
    const sourceRecord =
      lookupResolution?.record ||
      this.findSingleRecordForIdParam(
        paramName,
        previousToolResults,
        userMessage,
        currentParams,
        tool,
      );

    return Number(sourceRecord?.id) === Number(value);
  }

  protected getLookupConfig(definition: any, paramName: string, tool: any): any {
    const explicit = (definition as any)?.lookup;
    if (explicit) return explicit;

    if (paramName === 'id' || paramName.endsWith('Id')) {
      return {
        queryParam: 'search',
        resultPath: 'id',
        paginated: false,
        labelPath: 'name',
      };
    }

    return null;
  }

  protected findLookupTool(
    lookupConfig: any,
    tool: any,
    availableTools: any[],
  ): any | null {
    if (lookupConfig?.tool) {
      return (
        availableTools.find(
          (candidate) => candidate.name === lookupConfig.tool,
        ) || null
      );
    }

    const sameModuleReadTool = this.findSameModuleReadTool(tool, availableTools);
    if (sameModuleReadTool) return sameModuleReadTool;

    const targetTokens = this.tokenizeForToolSelection(
      [
        tool?.name || '',
        tool?.module || '',
        lookupConfig?.label || '',
        lookupConfig?.labelPath || '',
      ].join(' '),
    );

    const candidates = availableTools.filter((candidate) => {
      if (!candidate?.name) return false;
      const normalized = String(candidate.name).toLowerCase();
      return normalized.startsWith('get') || normalized.startsWith('list');
    });

    const scored = candidates
      .map((candidate) => {
        const candidateTokens = this.tokenizeForToolSelection(
          [
            candidate.name,
            candidate.description || '',
            candidate.module || '',
          ].join(' '),
        );
        const score = targetTokens.reduce((total, tokenValue) => {
          const best = candidateTokens.reduce(
            (max, candidateToken) =>
              Math.max(max, this.tokenSimilarity(tokenValue, candidateToken)),
            0,
          );
          return total + best;
        }, 0);

        return { candidate, score };
      })
      .sort((a, b) => b.score - a.score);

    return scored[0]?.score >= 1 ? scored[0].candidate : null;
  }

  protected findSameModuleReadTool(tool: any, availableTools: any[]): any | null {
    const moduleName = String(tool?.module || '');
    if (!moduleName) return null;

    const readTools = availableTools.filter((candidate) => {
      const name = String(candidate?.name || '');
      return (
        candidate?.module === moduleName &&
        /^(get|list|search|find)/i.test(name) &&
        !/byid$/i.test(name)
      );
    });
    if (readTools.length === 0) return null;

    const normalizedModule = this.normalizeToolName(moduleName);
    const exactPluralName = `get${normalizedModule}s`;
    const exactSingularName = `get${normalizedModule}`;

    return (
      readTools.find((candidate) => {
        const normalizedName = this.normalizeToolName(
          String(candidate?.name || ''),
        );
        return (
          normalizedName === exactPluralName ||
          normalizedName === exactSingularName
        );
      }) || readTools[0]
    );
  }

  protected extractLookupQuery(
    lookupConfig: any,
    paramName: string,
    currentParams: Record<string, any>,
    userMessage: string,
    tool: any,
  ): string | undefined {
    const aliasPattern = this.buildLookupAliasPattern(paramName, tool);
    const filenameToken = this.extractFileLikeToken(userMessage);
    const currentEntityName =
      paramName === 'id'
        ? this.extractCurrentEntityNameForLookup(userMessage, tool)
        : undefined;
    const namedEntityQuery = this.extractLookupEntityQuery(
      paramName,
      userMessage,
    );
    const shouldAvoidTargetName =
      paramName === 'id' && this.isMutationTool(String(tool?.name || ''));
    const preferredParams = [
      lookupConfig?.queryValue,
      typeof currentParams?.[paramName] === 'string'
        ? currentParams[paramName]
        : undefined,
      namedEntityQuery,
      currentParams?.search,
      currentParams?.query,
      currentParams?.code,
      currentEntityName,
      paramName === 'id' ? filenameToken : undefined,
      shouldAvoidTargetName ? undefined : currentParams?.name,
      shouldAvoidTargetName ? undefined : currentParams?.title,
    ];

    for (const value of preferredParams) {
      if (typeof value === 'string' && value.trim()) return value.trim();
    }

    const quotedMatch = userMessage.match(/['\"]([^'\"]{2,})['\"]/);
    if (quotedMatch?.[1]) return quotedMatch[1].trim();

    const simplePattern = new RegExp(
      `(?:${aliasPattern}|${this.escapeRegExp(tool?.name || '')})\\s+(.+?)(?:\\s+to\\s+|\\s+as\\s+|\\s+pentru\\s+|\\s+de\\s+|\\s+la\\s+|\\s+cu\\s+|\\s+si\\s+|\\s+și\\s+|\\s*$)`,
      'i',
    );
    const match = userMessage.match(simplePattern);
    if (match?.[1]) {
      const cleaned = match[1].trim();
      if (cleaned) return cleaned;
    }

    if ((paramName === 'id' || paramName.endsWith('Id')) && lookupConfig?.tool) {
      return undefined;
    }

    return this.cleanRequiredParamText(userMessage);
  }

  protected extractCurrentEntityNameForLookup(
    userMessage: string,
    tool: any,
  ): string | undefined {
    const entityAliases = this.getLookupEntityAliases(tool);
    if (entityAliases.length === 0) return undefined;

    const entityPattern = entityAliases
      .map((alias) => this.escapeRegExp(alias))
      .join('|');
    const patterns = [
      new RegExp(
        `\\b(?:modifica|modifică|redenume(?:ste|ște)|schimba|schimbă|update|edit(?:eaza|ează)?)\\s+(?:${entityPattern})\\s+(.+?)(?:\\s+cu\\s+numele\\b|\\s+with\\s+(?:the\\s+)?name\\b|\\s+to\\b|\\s+as\\b|$)`,
        'i',
      ),
      new RegExp(
        `\\b(?:sterge|șterge|delete|remove|elimina|elimină)\\s+(?:${entityPattern})\\s+(.+?)(?:\\s*$)`,
        'i',
      ),
    ];

    for (const pattern of patterns) {
      const match = userMessage.match(pattern);
      const value = match?.[1] ? this.cleanRequiredParamText(match[1]) : '';
      if (value) return value;
    }

    return undefined;
  }

  protected getLookupEntityAliases(tool: any): string[] {
    const aliases = new Set<string>();
    const normalizedModule = this.normalizeSearchText(
      String(tool?.module || ''),
    );

    this.getModuleAliases(tool?.module).forEach((alias) => aliases.add(alias));

    if (tool?.module && !normalizedModule) {
      aliases.add(String(tool.module));
    }

    return Array.from(aliases);
  }

  protected extractFileLikeToken(value: string): string | undefined {
    const match = String(value || '').match(
      /\b[\w\-.]+\.(?:txt|md|pdf|doc|docx|xls|xlsx|csv|tsv|png|jpg|jpeg|gif|webp|zip|rar|7z|json|xml|yml|yaml)\b/i,
    );
    return match?.[0];
  }

  protected buildLookupAliasPattern(paramName: string, tool: any): string {
    const baseName = paramName.replace(/Id$/, '');
    const aliases = new Set<string>([baseName]);

    if (tool?.name) {
      aliases.add(String(tool.name));
    }

    return Array.from(aliases)
      .map((alias) => this.escapeRegExp(alias))
      .join('|');
  }

  protected selectLookupRecord(
    records: any[],
    query: string,
    lookupConfig: any,
    paramName: string,
    tool: any,
  ): any | null {
    if (records.length === 1) return records[0];

    const labelPaths = [
      lookupConfig?.labelPath,
      'name',
      'title',
      'code',
      'prefix',
      'series.name',
      'series.prefix',
      'newSeries.name',
      'newRegister.name',
    ].filter(Boolean);
    const normalizedQuery = this.normalizeSearchText(String(query || ''));

    const exactMatch = records.find((record) =>
      labelPaths.some((path) => {
        const value = this.resolveRecordValue(record, String(path));
        return (
          value !== undefined &&
          this.normalizeSearchText(String(value)) === normalizedQuery
        );
      }),
    );
    if (exactMatch) return exactMatch;

    const scored = records
      .map((record) => {
        const recordText = labelPaths
          .map((path) => this.resolveRecordValue(record, String(path)))
          .filter(Boolean)
          .join(' ');

        return {
          record,
          score: this.tokenSimilarity(
            normalizedQuery,
            this.normalizeSearchText(recordText),
          ),
        };
      })
      .sort((a, b) => b.score - a.score);

    if (
      scored[0]?.score >= 0.85 &&
      (!scored[1] || scored[0].score - scored[1].score >= 0.2)
    ) {
      return scored[0].record;
    }

    throw new LookupAmbiguityError(tool?.name || '', paramName, query, records);
  }

  protected inferRequiredParamValue(
    name: string,
    definition: any,
    params: Record<string, any>,
    userMessage: string,
  ): any {
    const type = String(definition?.type || '').toLowerCase();

    if (type === 'string') {
      if (name === 'title' || name === 'name' || name === 'subject') {
        return this.inferTitleLikeValue(params, userMessage);
      }

      if (name === 'prefix') {
        return this.inferPrefixValue(params, userMessage);
      }

      if (this.isStartDateParam(name)) {
        return this.toIsoDateString(new Date());
      }

      if (this.isEndDateParam(name)) {
        const endDate = new Date();
        endDate.setFullYear(endDate.getFullYear() + 1);
        return this.toIsoDateString(endDate);
      }
    }

    if (type === 'number') {
      if (name === 'startNumber') return 1;
      if (name === 'minimumDigits') return 4;
    }

    return undefined;
  }

  protected inferPrefixValue(
    params: Record<string, any>,
    userMessage: string,
  ): string | undefined {
    const source =
      params.name ||
      params.title ||
      params.subject ||
      this.extractExplicitTitle(userMessage) ||
      userMessage;
    const basePrefix = this.buildPrefixFromName(source);
    const suffix = Date.now().toString(36).slice(-6).toUpperCase();
    return `${basePrefix}${suffix}`;
  }

  protected isStartDateParam(name: string): boolean {
    return /^(validityStart|startDate|dateStart|startsAt|startAt)$/i.test(name);
  }

  protected isEndDateParam(name: string): boolean {
    return /^(validityEnd|endDate|dateEnd|endsAt|endAt|expiryDate|expiresAt)$/i.test(
      name,
    );
  }

  protected toIsoDateString(date: Date): string {
    return date.toISOString();
  }

  protected inferTitleLikeValue(
    params: Record<string, any>,
    userMessage: string,
  ): string | undefined {
    const explicitTitle = this.extractExplicitTitle(userMessage);
    if (explicitTitle) return explicitTitle;

    const content = String(params.content || params.description || '').trim();
    if (content) {
      const firstLine = content
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find(Boolean);
      if (firstLine) return this.truncateInferredTitle(firstLine);
    }

    return this.truncateInferredTitle(this.cleanRequiredParamText(userMessage));
  }

  protected extractExplicitTitle(message: string): string | undefined {
    const patterns = [
      /\b(?:title|titlu|titled|numit[ao]?)\s*[:=]\s*["']?(.+?)["']?$/i,
      /\b(?:cu\s+titlul|with\s+title|called|named)\s+["']?(.+?)["']?$/i,
      /\b(?:cu\s+)?(?:numele|nume(?!\s+de\b)|name(?!\s+of\b))\s*[:=]?\s+["']?(.+?)["']?$/i,
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      const value = match?.[1] ? this.cleanRequiredParamText(match[1]) : '';
      if (value) return this.truncateInferredTitle(value);
    }

    return undefined;
  }

  protected truncateInferredTitle(value: string): string | undefined {
    const cleaned = this.cleanRequiredParamText(value);
    if (!cleaned) return undefined;
    return cleaned.length > 80 ? `${cleaned.slice(0, 77).trim()}...` : cleaned;
  }

  protected cleanRequiredParamText(value: string): string {
    return String(value || '')
      .replace(/^[\s:,-]+|[\s:,-]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  protected resolvePathFromPreviousToolResults(
    path: string,
    previousToolResults: any[],
  ): any | undefined {
    const pathSegments = path.split('.').filter(Boolean);
    if (pathSegments.length < 2) return undefined;

    for (let i = previousToolResults.length - 1; i >= 0; i--) {
      let current = previousToolResults[i].result;

      for (const segment of pathSegments) {
        if (!current || typeof current !== 'object' || !(segment in current)) {
          current = undefined;
          break;
        }
        current = current[segment];
      }

      if (current !== undefined && current !== null && current !== '') {
        return current;
      }
    }

    return undefined;
  }

  protected hasResultPathReference(params: Record<string, any>): boolean {
    return !!this.findUnresolvedResultPathParam(params);
  }

  protected findUnresolvedResultPathParam(
    params: Record<string, any>,
  ): { key: string; value: string } | null {
    for (const [key, value] of Object.entries(params || {})) {
      if (typeof value !== 'string') continue;
      if (!this.looksLikeResultPath(value)) continue;

      return { key, value };
    }

    return null;
  }

  protected looksLikeResultPath(value: string): boolean {
    const trimmed = String(value || '').trim();
    if (!/^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)+$/.test(trimmed)) {
      return false;
    }

    // Ignore filename-like literals such as "report.txt" or "MCP_rezumat_complet.txt".
    if (/^[\w-]+(?:\.[\w-]+)*\.[A-Za-z0-9]{2,5}$/.test(trimmed)) {
      return false;
    }

    return true;
  }

  protected findSingleRecordForIdParam(
    paramName: string,
    previousToolResults: any[],
    userMessage = '',
    currentParams: Record<string, any> = {},
    tool?: any,
  ): any | null {
    const rawParamTarget = paramName.replace(/Id$/, '');
    const scopedTarget =
      rawParamTarget === 'id'
        ? `${tool?.module || ''} ${String(tool?.name || '').replace(/^(update|create|delete|get|list)/i, '')}`
        : rawParamTarget;

    const targetTokens = this.tokenizeForToolSelection(scopedTarget);

    if (rawParamTarget === 'id' && targetTokens.length === 0) {
      return null;
    }

    const queryTokens = this.tokenizeForToolSelection(
      [
        userMessage,
        ...Object.entries(currentParams)
          .filter(([key]) => !key.endsWith('Id'))
          .map(([, value]) => String(value ?? '')),
      ].join(' '),
    );

    for (let i = previousToolResults.length - 1; i >= 0; i--) {
      const lookupTool = tool?.parameters?.[paramName]?.lookup?.tool;
      if (lookupTool && previousToolResults[i]?.toolName !== lookupTool) {
        continue;
      }
      if (
        rawParamTarget === 'id' &&
        !this.sourceToolMatchesTargetTokens(
          String(previousToolResults[i]?.toolName || ''),
          targetTokens,
        )
      ) {
        continue;
      }

      const records = this.extractRecords(previousToolResults[i].result);
      const lookupQueryTokens = this.tokenizeForToolSelection(
        [
          previousToolResults[i]?.params?.search,
          previousToolResults[i]?.params?.name,
          previousToolResults[i]?.params?.title,
          previousToolResults[i]?.params?.query,
        ]
          .filter((value) => typeof value === 'string' && value.trim())
          .join(' '),
      );

      if (lookupTool) {
        const recordFromDeclaredLookup = this.selectRecordFromDeclaredLookup(
          records,
          previousToolResults[i]?.params,
        );
        if (recordFromDeclaredLookup) return recordFromDeclaredLookup;
      }

      if (records.length !== 1) {
        const matchedByLookupQuery =
          lookupQueryTokens.length > 0
            ? this.findBestRecordByQuery(records, lookupQueryTokens)
            : null;
        if (matchedByLookupQuery) return matchedByLookupQuery;

        if (
          lookupTool &&
          previousToolResults[i]?.params?.search &&
          this.hasSpecificLookupSearch(previousToolResults[i].params.search)
        ) {
          const searchQuery = this.normalizeSearchText(
            previousToolResults[i].params.search,
          );
          const nameMatch = records.find((r) => {
            const name = this.normalizeSearchText(r?.name || '');
            return name.includes(searchQuery) || searchQuery.includes(name);
          });
          if (nameMatch) return nameMatch;
        }

        const matchedRecord = this.findBestRecordByQuery(records, queryTokens);
        if (matchedRecord) return matchedRecord;
        continue;
      }

      const record = records[0];
      if (!record || typeof record !== 'object' || !('id' in record)) continue;

      const sourceText = [
        previousToolResults[i].toolName,
        previousToolResults[i].params
          ? JSON.stringify(previousToolResults[i].params)
          : '',
        record.name || '',
        record.code || '',
        record.type || '',
      ].join(' ');
      const sourceTokens = new Set(this.tokenizeForToolSelection(sourceText));
      const targetMatchesSource =
        targetTokens.length === 0 ||
        targetTokens.some(
          (token) =>
            sourceTokens.has(token) ||
            Array.from(sourceTokens).some(
              (sourceToken) => this.tokenSimilarity(token, sourceToken) >= 0.8,
            ),
        );

      if (targetMatchesSource) {
        return record;
      }

      // Fallback: if the previous tool name directly relates to the param name,
      // return the single record even without fuzzy match.
      // Uses only the tool name (avoiding noise from JSON params) with
      // tokenSimilarity to handle singular/plural (e.g., 'category' ~ 'categories').
      if (
        targetTokens.length > 0 &&
        previousToolResults[i].toolName &&
        this.tokenizeForToolSelection(previousToolResults[i].toolName).some(
          (toolToken) =>
            targetTokens.some(
              (targetToken) =>
                this.tokenSimilarity(targetToken, toolToken) >= 0.8,
            ),
        )
      ) {
        return record;
      }
    }

    return null;
  }

  protected findRecordForLookupBackedParam(
    paramName: string,
    previousToolResults: any[],
    tool?: any,
  ): { record: any; toolName: string } | null {
    const lookupTool = tool?.parameters?.[paramName]?.lookup?.tool;
    const targetTokens = this.tokenizeForToolSelection(
      paramName.replace(/Id$/, ''),
    );

    if (!lookupTool && targetTokens.length === 0) return null;

    for (let i = previousToolResults.length - 1; i >= 0; i--) {
      const previousToolName = String(previousToolResults[i]?.toolName || '');
      if (!previousToolName) continue;

      const matchesLookupSource = lookupTool
        ? this.normalizeToolName(previousToolName) ===
          this.normalizeToolName(String(lookupTool))
        : this.lookupToolNameMatchesParam(previousToolName, targetTokens);
      if (!matchesLookupSource) continue;

      const record = this.selectRecordFromDeclaredLookup(
        this.extractRecords(previousToolResults[i]?.result),
        previousToolResults[i]?.params,
      );
      if (!record?.id) continue;

      return { record, toolName: previousToolName };
    }

    return null;
  }

  protected lookupToolNameMatchesParam(
    toolName: string,
    targetTokens: string[],
  ): boolean {
    if (targetTokens.length === 0 || !this.isLookupTool(toolName)) {
      return false;
    }

    const toolTokens = this.tokenizeForToolSelection(toolName);
    return targetTokens.some((targetToken) =>
      toolTokens.some(
        (toolToken) => this.tokenSimilarity(targetToken, toolToken) >= 0.8,
      ),
    );
  }

  protected selectRecordFromDeclaredLookup(
    records: any[],
    lookupParams: Record<string, any> = {},
  ): any | null {
    const validRecords = records.filter(
      (record) => record && typeof record === 'object' && 'id' in record,
    );
    if (validRecords.length === 0) return null;
    if (validRecords.length === 1) return validRecords[0];

    const lookupQuery = [
      lookupParams?.search,
      lookupParams?.name,
      lookupParams?.title,
      lookupParams?.query,
      lookupParams?.code,
      lookupParams?.prefix,
    ].find(
      (value) => typeof value === 'string' && String(value).trim().length > 0,
    );
    if (!lookupQuery) return null;

    return this.findBestRecordByQuery(
      validRecords,
      this.tokenizeForToolSelection(String(lookupQuery)),
    );
  }

  protected hasSpecificLookupSearch(value: string): boolean {
    const tokens = this.tokenizeForToolSelection(String(value || ''));
    if (tokens.length >= 2) return true;

    const [token] = tokens;
    return !!token && token.length >= 4 && !this.isGenericLookupToken(token);
  }

  protected isGenericLookupToken(token: string): boolean {
    return this.normalizeSearchText(token).length <= 3;
  }

  protected sourceToolMatchesTargetTokens(
    sourceToolName: string,
    targetTokens: string[],
  ): boolean {
    if (targetTokens.length === 0) return false;

    const sourceTokens = this.tokenizeForToolSelection(sourceToolName);
    return targetTokens.some(
      (token) =>
        sourceTokens.includes(token) ||
        sourceTokens.some(
          (sourceToken) => this.tokenSimilarity(token, sourceToken) >= 0.8,
        ),
    );
  }

  protected normalizeLookupSearchParam(
    tool: any,
    params: Record<string, any>,
  ): Record<string, any> {
    if (!tool?.parameters || !params) return params;

    const hasSearchParam = Object.prototype.hasOwnProperty.call(
      tool.parameters,
      'search',
    );
    if (!hasSearchParam || this.hasUsableParamValue(params.search)) {
      return params;
    }

    const fallback = [params.name, params.title, params.query].find((value) =>
      this.hasUsableParamValue(value),
    );
    if (!this.hasUsableParamValue(fallback)) return params;

    const normalized = {
      ...params,
      search: String(fallback).trim(),
    };

    console.log(
      `Normalized lookup params for tool '${tool.name}': mapped name/title/query to search='${normalized.search}'`,
    );

    return normalized;
  }

  protected findBestRecordByQuery(
    records: any[],
    queryTokens: string[],
  ): any | null {
    if (queryTokens.length === 0) return null;

    const scored = records
      .filter(
        (record) => record && typeof record === 'object' && 'id' in record,
      )
      .map((record) => {
        const recordTokens = this.tokenizeForToolSelection(
          this.getSearchableRecordText(record),
        );
        const score = queryTokens.reduce((total, queryToken) => {
          const best = recordTokens.reduce(
            (max, recordToken) =>
              Math.max(max, this.tokenSimilarity(queryToken, recordToken)),
            0,
          );
          return total + best;
        }, 0);

        return { record, score };
      })
      .sort((a, b) => b.score - a.score);

    const best = scored[0];
    const second = scored[1];

    if (!best || best.score < 1.6) return null;
    if (second && best.score - second.score < 0.4) return null;

    return best.record;
  }


}
