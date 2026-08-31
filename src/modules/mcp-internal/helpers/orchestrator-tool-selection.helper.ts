import { OrchestratorHistoryHelpers } from './orchestrator-history.helper';

export abstract class OrchestratorToolSelectionHelpers extends OrchestratorHistoryHelpers {
  protected abstract config: any;
  protected abstract client: any;
  protected abstract ragService: any;

  protected abstract getLookupConfig(
    definition: any,
    paramName: string,
    tool: any,
  ): any;

  protected abstract findLookupTool(
    lookupConfig: any,
    currentTool: any,
    availableTools: any[],
  ): any;

  protected async selectRelevantPromptTools(
    message: string,
    availableTools: any[],
  ) {
    const finalAnswerTools = availableTools.filter(
      (tool) => tool.name === 'final_answer' || tool.module == null,
    );
    const searchableTools = availableTools.filter(
      (tool) => tool.name !== 'final_answer' && tool.module != null,
    );

    if (searchableTools.length === 0) return finalAnswerTools;

    try {
      const retrievalQuery = await this.buildToolRetrievalQuery(message);
      const toolDocuments = await Promise.all(
        searchableTools.map((tool, index) =>
          this.ragService.createDocument(
            this.buildToolRetrievalContent(tool),
            index,
            tool.name,
            tool.name,
          ),
        ),
      );
      const retrievedDocuments =
        await this.ragService.retrieveDocumentsBySimilarity(
          retrievalQuery,
          toolDocuments,
          Math.min(8, searchableTools.length),
        );
      const retrievedToolNames = new Set(
        retrievedDocuments
          .map((document) => document.sourceTitle || document.kbName)
          .filter(Boolean),
      );
      const retrievedTools = searchableTools.filter((tool) =>
        retrievedToolNames.has(tool.name),
      );
      const mentionedModuleTools = this.getMentionedModuleTools(
        message,
        searchableTools,
      );
      const lookupDependencyTools = this.getLookupDependencyTools(
        [...retrievedTools, ...mentionedModuleTools],
        searchableTools,
      );
      const selectedTools = this.dedupeTools([
        ...finalAnswerTools,
        ...mentionedModuleTools,
        ...retrievedTools,
        ...lookupDependencyTools,
      ]);

      console.log(
        `Selected ${selectedTools.length}/${availableTools.length} tools for prompt using semantic embeddings: ${selectedTools
          .map((tool) => tool.name)
          .join(', ')}`,
      );

      return selectedTools;
    } catch (error: any) {
      console.warn(
        `Semantic tool selection failed, using module-filtered tools: ${error.message}`,
      );
      return availableTools;
    }
  }

  protected limitPromptToolsForOllamaCloud(
    tools: any[],
    message: string,
  ): any[] {
    const maxCloudPromptTools = 5;
    if (tools.length <= maxCloudPromptTools) return tools;

    const normalizedMessage = this.normalizeSearchText(message || '');
    const isReadIntent =
      /\b(cate|cat|lista|listeaza|arata|afiseaza|vezi|show|list|get|find|search|how many)\b/.test(
        normalizedMessage,
      );

    return tools
      .map((tool, index) => ({
        tool,
        index,
        score: this.scorePromptToolForCloud(
          tool,
          normalizedMessage,
          isReadIntent,
        ),
      }))
      .sort(
        (left, right) => right.score - left.score || left.index - right.index,
      )
      .slice(0, maxCloudPromptTools)
      .sort((left, right) => left.index - right.index)
      .map((entry) => entry.tool);
  }

  protected getModuleAliases(moduleName: string | null | undefined): string[] {
    return moduleName ? [String(moduleName)] : [];
  }

  protected getToolAliases(tool: any): string[] {
    return [
      ...this.getModuleAliases(tool?.module),
      ...(Array.isArray(tool?.aliases) ? tool.aliases : []),
      ...(Array.isArray(tool?.moduleAliases) ? tool.moduleAliases : []),
    ].filter((alias) => typeof alias === 'string' && alias.trim());
  }

  protected dedupeTools(tools: any[]) {
    const seen = new Set<string>();
    return tools.filter((tool) => {
      if (seen.has(tool.name)) return false;
      seen.add(tool.name);
      return true;
    });
  }

  private scorePromptToolForCloud(
    tool: any,
    normalizedMessage: string,
    isReadIntent: boolean,
  ): number {
    const name = String(tool?.name || '');
    const toolAliases = this.getToolAliases(tool).map((alias) =>
      this.normalizeSearchText(alias),
    );
    const moduleMentioned = toolAliases.some((alias) =>
      this.containsWholeToken(normalizedMessage, alias),
    );

    let score = name === 'final_answer' ? 100 : 0;
    if (moduleMentioned) score += 50;
    if (/^(get|list|search|find)/i.test(name)) score += isReadIntent ? 40 : 10;
    if (/byid$/i.test(name) || /recordbyid$/i.test(name)) score -= 12;
    if (/^(create|update|delete|publish)/i.test(name))
      score += isReadIntent ? -25 : 15;

    return score;
  }

  private getLookupDependencyTools(
    selectedTools: any[],
    allTools: any[],
  ): any[] {
    const dependencyNames = new Set<string>();

    for (const tool of selectedTools) {
      for (const [paramName, definition] of Object.entries(
        tool?.parameters || {},
      ) as Array<[string, any]>) {
        const explicitLookupTool = definition?.lookup?.tool;
        if (explicitLookupTool) {
          dependencyNames.add(String(explicitLookupTool));
          continue;
        }

        if (paramName === 'id' || paramName.endsWith('Id')) {
          const inferredLookupTool = this.findLookupTool(
            this.getLookupConfig(definition, paramName, tool),
            tool,
            allTools,
          );
          if (inferredLookupTool?.name) {
            dependencyNames.add(String(inferredLookupTool.name));
          }
        }
      }
    }

    return allTools.filter((tool) => dependencyNames.has(tool.name));
  }

  private getMentionedModuleTools(message: string, allTools: any[]): any[] {
    const normalizedMessage = this.normalizeSearchText(String(message || ''));
    const mentionedModules = new Set<string>();

    for (const tool of allTools) {
      const moduleName = String(tool?.module || '');
      if (!moduleName) continue;

      const aliases = this.getToolAliases(tool);
      if (
        aliases.some((alias) =>
          this.containsWholeToken(
            normalizedMessage,
            this.normalizeSearchText(alias),
          ),
        )
      ) {
        mentionedModules.add(moduleName);
      }
    }

    return allTools.filter((tool) =>
      mentionedModules.has(String(tool?.module || '')),
    );
  }

  private async buildToolRetrievalQuery(message: string): Promise<string> {
    const translationPrompt = [
      'Translate the user request into a concise English search query for selecting software tools.',
      'Preserve numbers, IDs, names, dates, and intent.',
      'Output only the translated query. No JSON. No explanation.',
      '',
      `User request: ${message}`,
    ].join('\n');

    const isOllamaCloud =
      this.config.ollama.url?.includes('ollama.com') || false;
    const headers: any = { 'Content-Type': 'application/json' };
    if (isOllamaCloud && this.config.ollama.apiKey) {
      headers['Authorization'] = `Bearer ${this.config.ollama.apiKey}`;
    }

    try {
      const response = await this.client.post(
        this.config.ollama.url,
        {
          model: this.config.ollama.model,
          messages: [{ role: 'user', content: translationPrompt }],
          stream: false,
          options: { temperature: 0 },
          keep_alive: '24h',
        },
        {
          headers,
          timeout: 60000,
        },
      );

      const translated = (response.data.message?.content || '').trim();
      if (!translated) return message;

      console.log(`🔎 Tool retrieval query: ${translated}`);
      return `${message}\n${translated}`;
    } catch (error: any) {
      console.warn(
        `Tool retrieval query translation failed, using original message: ${error.response?.data?.error || error.message}`,
      );
      return message;
    }
  }

  private buildToolRetrievalContent(tool: any): string {
    const parameters = Object.entries(tool.parameters || {})
      .map(([name, parameter]: [string, any]) => {
        const requiredText = parameter.required ? 'required' : 'optional';
        return `${name} ${parameter.type} ${requiredText} ${parameter.description || ''}`;
      })
      .join('\n');

    const moduleAliases = this.getToolAliases(tool);

    return [
      `Tool name: ${tool.name}`,
      `Module: ${tool.module || ''}`,
      `Module aliases: ${moduleAliases.join(', ')}`,
      `Description: ${tool.description || ''}`,
      `Route: ${tool.route || ''}`,
      `Method: ${tool.method || ''}`,
      `Parameters:\n${parameters}`,
    ].join('\n');
  }
}
