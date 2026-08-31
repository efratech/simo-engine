import { Injectable, OnModuleInit } from '@nestjs/common';
import axios from 'axios';
import { ToolRegistry } from '../helpers/tool.registry';
import { ToolDefinition, ToolParameter } from 'src/common/types/mcp.types';
import { CreateToolDto } from '../dto/tool.dto';
import { PrismaService } from '../../../prisma/prisma.service';

/**
 * Stored format for a tool (JSON-serializable, no handler function)
 */
export interface StoredTool {
  id?:number;
  name: string;
  module: string;
  aliases?: string[];
  moduleAliases?: string[];
  description: string;
  parameters: Record<string, ToolParameter>;
  route: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  idParam?: string;
  /** Default params merged into every request (user params override these) */
  defaultParams?: Record<string, any>;
  /** Frontend link pattern for AI response links. Use {id} as placeholder. e.g. "/projects/{id}" or "/tasks?taskId={id}" */
  linkPattern?: string;
}

@Injectable()
export class ToolsService implements OnModuleInit {
  private readonly toolMetadataParamKey = '__toolMetadata';

  /**
   * Current API base URL for this request (set per-request, same as Python's global API_BASE).
   * e.g. "https://your-app.com" — the handler prepends this to the relative route.
   */
  private currentApiBase = '';

  constructor(
    private readonly toolRegistry: ToolRegistry,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Set the API base URL for the current request.
   * Called by OrchestratorService.processMessage() before executing tools.
   */
  setApiBase(apiBase: string) {
    this.currentApiBase = apiBase;
  }

  onModuleInit() {
    // Always register the built-in final_answer tool first
    this.toolRegistry.register(this.buildFinalAnswerTool());

    // Load all persisted tools into the registry on startup
    this.loadFromDb().then((stored) => {
      for (const tool of stored) {
        const definition = this.buildToolDefinition(tool);
        this.toolRegistry.register(definition);
      }
      if (stored.length > 0) {
        console.log(`✅ Loaded ${stored.length} tools from database`);
      }
    });
  }

  /**
   * Built-in final_answer tool — always registered, never stored in JSON.
   * Extracts response text from params and returns it directly (no HTTP call).
   */
  private buildFinalAnswerTool(): ToolDefinition {
    return {
      name: 'final_answer',
      module: null,
      description: 'Answer normally when no tool is required',
      parameters: {
        text: {
          type: 'string',
          required: true,
          description: 'The response text to show the user',
        },
      },
      handler: async (params: any, _token: string) => {
        let text: string = params?.text ?? '';
        console.log(`💬 Raw tool response: ${text}`);
        if (!text) text = params?.response ?? '';
        if (!text) text = params?.answer ?? '';
        if (!text) {
          if (typeof params === 'string') text = params;
          else if (params) text = String(params);
        }
        console.log(`💬 Final answer: ${text}`);
        return text;
      },
    };
  }

  /**
   * Create a new tool, persist it, and register it in the registry.
   */
  async create(
    dto: CreateToolDto,
  ): Promise<{ name: string; registered: boolean; sync?: boolean }> {
    // Infer HTTP method from tool name if not provided
    const method = dto.method || this.inferMethod(dto.name);

    const stored: StoredTool = {
      id:dto.id,
      name: dto.name,
      module: dto.module,
      aliases: this.cleanStringArray(dto.aliases),
      moduleAliases: this.cleanStringArray(dto.moduleAliases),
      description: dto.description,
      parameters: dto.parameters as Record<string, ToolParameter>,
      route: dto.route,
      method,
      idParam: dto.idParam,
      defaultParams: dto.defaultParams,
      linkPattern: dto.linkPattern,
    };

    // Persist to DB
    await this.prisma.mcpInternalTool.upsert({
      where: { name: stored.name },
      update: {
        module: stored.module,
        description: stored.description,
        parameters: this.serializeStoredParameters(stored) as any,
        route: stored.route,
        method: stored.method,
        idParam: stored.idParam,
        defaultParams: stored.defaultParams as any,
        linkPattern: stored.linkPattern,
        updatedAt: new Date(),
      },
      create: {
        name: stored.name,
        module: stored.module,
        description: stored.description,
        parameters: this.serializeStoredParameters(stored) as any,
        route: stored.route,
        method: stored.method,
        idParam: stored.idParam,
        defaultParams: stored.defaultParams as any,
        linkPattern: stored.linkPattern,
      },
    });

    // Register in live registry
    const definition = this.buildToolDefinition(stored);
    this.toolRegistry.register(definition);

    console.log(
      `✅ [Sync] → mcp → ${stored.name} → ${stored.method} ${stored.route}`,
    );

    return { name: stored.name, registered: true };
  }

  /**
   * Create multiple tools at once (batch registration).
   * Tools with the same name will replace existing definitions.
   */
  async createBatch(dtos: CreateToolDto[]): Promise<{
    results: Array<{ name: string; registered: boolean; error?: string }>;
  }> {
    const results = await Promise.all(
      dtos.map(async (dto) => {
        try {
          return await this.create(dto);
        } catch (error) {
          return {
            name: dto.name,
            registered: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }),
    );
    return { results };
  }

  /**
   * List all persisted tools.
   */
  async listAll(): Promise<StoredTool[]> {
    return this.loadFromDb();
  }

  async findById(id: number): Promise<StoredTool|null> {
   return this.loadOneFromDb(id);
  }

  // ───────── internals ─────────

  private buildToolDefinition(stored: StoredTool): ToolDefinition {
    return {
      name: stored.name,
      module: stored.module,
      aliases: stored.aliases,
      moduleAliases: stored.moduleAliases,
      description: stored.description,
      parameters: this.enrichToolParameters(stored),
      handler: this.createHandler(stored),
      route: stored.route,
      method: stored.method,
      idParam: stored.idParam,
      defaultParams: stored.defaultParams,
      linkPattern: stored.linkPattern,
    };
  }

  private enrichToolParameters(
    stored: StoredTool,
  ): Record<string, ToolParameter> {
    const parameters = Object.fromEntries(
      Object.entries(stored.parameters || {}).map(([name, definition]) => [
        name,
        { ...definition },
      ]),
    ) as Record<string, ToolParameter>;

    const isMutationTool = /^(update|delete|remove|duplicate)/i.test(
      stored.name,
    );
    if (!isMutationTool) return parameters;

    const idParamNames = new Set<string>();
    if (stored.idParam) idParamNames.add(stored.idParam);
    for (const paramName of Object.keys(parameters)) {
      if (paramName === 'id' || paramName.endsWith('Id')) {
        idParamNames.add(paramName);
      }
    }
    if (idParamNames.size === 0) idParamNames.add('id');

    for (const paramName of idParamNames) {
      const existing = parameters[paramName];
      parameters[paramName] = {
        ...existing,
        type: existing?.type || 'number',
        required: existing?.required ?? true,
        description:
          existing?.description ||
          `ID-ul inregistrarii pentru ${stored.name}. Daca utilizatorul da un nume, rezolva ID-ul cu lookup-ul modulului inainte de mutatie.`,
        lookup: existing?.lookup || {
          queryParam: 'search',
          resultPath: 'id',
          labelPath: 'name',
          paginated: false,
        },
      };
    }

    return parameters;
  }

  /**
   * Build a generic HTTP handler that calls the specified route
   * with the given method, forwarding the user's JWT token.
   */
  private createHandler(
    stored: StoredTool,
  ): (params: any, token: string) => Promise<any> {
    // Capture reference to service so handler can read currentApiBase at execution time
    const service = this;

    return async (params: any, token: string) => {
      if (!service.currentApiBase) {
        throw new Error(
          `❌ apiBase not set. Make sure the frontend sends "apiBase" in the orchestrator request body (e.g. "apiBase": "https://your-api.com").`,
        );
      }

      let route = stored.route;
      const cleanParams = { ...(stored.defaultParams ?? {}), ...params };

      if (
        stored.name === 'publishFormVersion' &&
        cleanParams.formId &&
        !cleanParams.formVersionId
      ) {
        const formResponse = await axios.get(
          `${service.currentApiBase}/forms/api/${cleanParams.formId}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000,
          },
        );
        const lastVersionId = formResponse.data?.lastVersionId;
        if (lastVersionId) {
          cleanParams.formVersionId = lastVersionId;
          console.log(
            `Auto-resolved publishFormVersion.formVersionId to ${lastVersionId} from form ${cleanParams.formId}`,
          );
        } else {
          throw new Error(
            `Could not resolve formVersionId: form ${cleanParams.formId} has no lastVersionId`,
          );
        }
      }

      if (stored.idParam && cleanParams[stored.idParam]) {
        route = route.replace(
          `:${stored.idParam}`,
          String(cleanParams[stored.idParam]),
        );
        delete cleanParams[stored.idParam];
      }
      route = route.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (match, key) => {
        const value = cleanParams[key];
        if (value === undefined || value === null || value === '') return match;
        delete cleanParams[key];
        return String(value);
      });

      if (stored.name === 'uploadFile' && cleanParams.existingFileId) {
        let targetSpaceId = Number(cleanParams.spaceId);

        if (!targetSpaceId || targetSpaceId <= 0) {
          const privateSpaceResponse = await axios.get(
            `${service.currentApiBase}/files/api/user/private-space`,
            {
              headers: { Authorization: `Bearer ${token}` },
              timeout: 15000,
            },
          );
          targetSpaceId = Number(privateSpaceResponse.data?.spaceId);
        }

        if (!targetSpaceId || targetSpaceId <= 0) {
          throw new Error('Could not resolve user private files space');
        }

        const copyResponse = await axios.post(
          `${service.currentApiBase}/files/api/files/${cleanParams.existingFileId}/copy`,
          {
            spaceId: targetSpaceId,
            folderId: cleanParams.folderId
              ? Number(cleanParams.folderId)
              : undefined,
            destType: cleanParams.folderId ? 'folder' : 'space',
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            timeout: 30000,
          },
        );

        console.log(
          `Copied uploaded attachment fileId ${cleanParams.existingFileId} to files space ${targetSpaceId}`,
        );

        return {
          ...copyResponse.data,
          spaceId: targetSpaceId,
        };
      }

      if (stored.name === 'getDocuments' && cleanParams.status) {
        this.moveParamToTableStateColumnFilter(
          cleanParams,
          'status',
          this.normalizeDocumentStatus(cleanParams.status),
        );
      }

      // Normalize common lookup aliases before filtering undeclared params.
      // Some model outputs use name/title/query while MCP tool expects search.
      if (
        Object.prototype.hasOwnProperty.call(
          stored.parameters || {},
          'search',
        ) &&
        (cleanParams.search === undefined ||
          cleanParams.search === null ||
          String(cleanParams.search).trim() === '')
      ) {
        const fallbackSearch = [
          cleanParams.name,
          cleanParams.title,
          cleanParams.query,
        ].find(
          (value) =>
            value !== undefined &&
            value !== null &&
            String(value).trim() !== '',
        );

        if (fallbackSearch !== undefined) {
          cleanParams.search = String(fallbackSearch).trim();
          delete cleanParams.name;
          delete cleanParams.title;
          delete cleanParams.query;
          console.log(
            `Normalized lookup params for tool '${stored.name}': mapped name/title/query to search='${cleanParams.search}'`,
          );
        }
      }

      const allowedParamNames = new Set([
        ...Object.keys(stored.parameters || {}),
        ...Object.keys(stored.defaultParams || {}),
      ]);
      if (stored.name === 'createArchiveRequest') {
        allowedParamNames.add('file');
        allowedParamNames.add('fileId');
      }
      if (stored.name === 'getDocuments') {
        allowedParamNames.add('tableState');
      }
      for (const paramName of Object.keys(cleanParams)) {
        if (!allowedParamNames.has(paramName)) {
          console.log(
            `Dropping undeclared parameter '${paramName}' for tool '${stored.name}'`,
          );
          delete cleanParams[paramName];
        }
      }

      const url = `${service.currentApiBase}${route}`;
      console.log(`🔗 Resolved URL: ${url}`);

      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };

      console.log(`🌐 Tool [${stored.name}]: ${stored.method} ${url}`);

      try {
        let response;
        switch (stored.method) {
          case 'GET':
            response = await axios.get(url, {
              headers,
              params: cleanParams,
              timeout: 15000,
            });
            break;
          case 'POST':
            if (this.shouldSendAsFormUrlEncoded(stored, cleanParams)) {
              response = await axios.post(
                url,
                this.toFormUrlEncoded(cleanParams),
                {
                  headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/x-www-form-urlencoded',
                  },
                  timeout: 15000,
                },
              );
            } else {
              response = await axios.post(url, cleanParams, {
                headers,
                timeout: 15000,
              });
            }
            break;
          case 'PUT':
            response = await axios.put(url, cleanParams, {
              headers,
              timeout: 15000,
            });
            break;
          case 'DELETE':
            response = await axios.delete(url, { headers, timeout: 15000 });
            break;
        }

        if (response.status === 403) {
          throw new Error(
            '❌ Nu ai permisiunile necesare pentru această acțiune.',
          );
        }

        if (
          stored.name === 'createOcr' &&
          response.data?.id &&
          response.data?.originalFileId
        ) {
          await axios.get(
            `${service.currentApiBase}/ocr/api/processFile/${response.data.originalFileId}`,
            {
              headers: { Authorization: `Bearer ${token}` },
              timeout: 15000,
            },
          );

          return {
            ...response.data,
            processingStarted: true,
          };
        }

        return response.data;
      } catch (error: any) {
        const status = error.response?.status;
        const rawMsg =
          error.response?.data?.message ||
          error.response?.data ||
          error.message;
        const msg =
          typeof rawMsg === 'object' ? JSON.stringify(rawMsg) : rawMsg;
        throw new Error(
          `Failed to execute ${stored.name}: ${status ? `[${status}] ` : ''}${msg}`,
        );
      }
    };
  }

  private shouldSendAsFormUrlEncoded(
    stored: StoredTool,
    params: Record<string, any>,
  ): boolean {
    return (
      stored.name === 'createOcr' && !!params.existingFileId && !params.file
    );
  }

  private toFormUrlEncoded(params: Record<string, any>): URLSearchParams {
    const body = new URLSearchParams();

    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;
      body.append(key, String(value));
    }

    return body;
  }

  private moveParamToTableStateColumnFilter(
    params: Record<string, any>,
    paramName: string,
    value: any,
  ) {
    if (value === undefined || value === null || value === '') return;

    const tableState = this.parseTableStateParam(params.tableState);
    const columnFilters = Array.isArray(tableState.columnFilters)
      ? tableState.columnFilters.filter(
          (filter: any) => filter?.id !== paramName,
        )
      : [];

    columnFilters.push({
      id: paramName,
      value: Array.isArray(value) ? value : [value],
    });

    params.tableState = JSON.stringify({
      ...tableState,
      columnFilters,
    });
    delete params[paramName];

    console.log(
      `Mapped '${paramName}' parameter to tableState column filter for getDocuments`,
    );
  }

  private parseTableStateParam(value: any): Record<string, any> {
    if (!value) return {};
    if (typeof value === 'object' && !Array.isArray(value)) return value;
    if (typeof value !== 'string') return {};

    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch {
      return {};
    }
  }

  private normalizeDocumentStatus(value: any): string {
    const normalized = String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');

    const aliases: Record<string, string> = {
      completed: 'COMPLETED',
      complete: 'COMPLETED',
      finalizat: 'COMPLETED',
      finalizata: 'COMPLETED',
      finalizate: 'COMPLETED',
      finalizati: 'COMPLETED',
      draft: 'DRAFT',
      ciorna: 'DRAFT',
      in_progress: 'IN_PROGRESS',
      progress: 'IN_PROGRESS',
      progres: 'IN_PROGRESS',
      in_lucru: 'IN_PROGRESS',
      archived: 'ARCHIVED',
      arhivat: 'ARCHIVED',
      arhivata: 'ARCHIVED',
      arhivate: 'ARCHIVED',
      arhivati: 'ARCHIVED',
    };

    return aliases[normalized] || String(value).trim().toUpperCase();
  }

  private inferMethod(toolName: string): 'GET' | 'POST' | 'PUT' | 'DELETE' {
    if (toolName.startsWith('get_') || toolName.startsWith('list_'))
      return 'GET';
    if (toolName.startsWith('create_') || toolName.startsWith('add_'))
      return 'POST';
    if (toolName.startsWith('update_') || toolName.startsWith('edit_'))
      return 'PUT';
    if (toolName.startsWith('delete_') || toolName.startsWith('remove_'))
      return 'DELETE';
    return 'POST';
  }

  private async loadFromDb(): Promise<StoredTool[]> {
    try {
      const tools = await this.prisma.mcpInternalTool.findMany();
      return tools.map((tool) => {
        const { parameters, aliases, moduleAliases } =
          this.deserializeStoredParameters(
            (tool.parameters as unknown as Record<string, any>) || {},
          );

        return {
          id:tool.id,
          name: tool.name,
          module: tool.module,
          aliases,
          moduleAliases,
          description: tool.description || '',
          parameters,
          route: tool.route,
          method: tool.method as 'GET' | 'POST' | 'PUT' | 'DELETE',
          idParam: tool.idParam || undefined,
          defaultParams:
            (tool.defaultParams as unknown as Record<string, any>) || undefined,
          linkPattern: tool.linkPattern || undefined,
        };
      });
    } catch (e) {
      console.warn('⚠️ Failed to load tools from database:', e);
      return [];
    }
  }

  private async loadOneFromDb(id: number): Promise<StoredTool | null> {
  try {
    const tool = await this.prisma.mcpInternalTool.findUnique({
      where: { id },
    });

    if (!tool) {
      return null;
    }

    const { parameters, aliases, moduleAliases } =
      this.deserializeStoredParameters(
        (tool.parameters as unknown as Record<string, any>) || {},
      );

    return {
      name: tool.name,
      module: tool.module,
      aliases,
      moduleAliases,
      description: tool.description || '',
      parameters,
      route: tool.route,
      method: tool.method as 'GET' | 'POST' | 'PUT' | 'DELETE',
      idParam: tool.idParam || undefined,
      defaultParams:
        (tool.defaultParams as unknown as Record<string, any>) || undefined,
      linkPattern: tool.linkPattern || undefined,
    };
  } catch (e) {
    console.warn(`⚠️ Failed to load tool "${name}" from database:`, e);
    return null;
  }
}

  private serializeStoredParameters(stored: StoredTool): Record<string, any> {
    const parameters = { ...(stored.parameters || {}) } as Record<string, any>;
    const aliases = this.cleanStringArray(stored.aliases);
    const moduleAliases = this.cleanStringArray(stored.moduleAliases);

    if (aliases?.length || moduleAliases?.length) {
      parameters[this.toolMetadataParamKey] = {
        aliases,
        moduleAliases,
      };
    }

    return parameters;
  }

  private deserializeStoredParameters(parameters: Record<string, any>): {
    parameters: Record<string, ToolParameter>;
    aliases?: string[];
    moduleAliases?: string[];
  } {
    const metadata = parameters?.[this.toolMetadataParamKey] || {};
    const cleanedParameters = { ...(parameters || {}) };
    delete cleanedParameters[this.toolMetadataParamKey];

    return {
      parameters: cleanedParameters as Record<string, ToolParameter>,
      aliases: this.cleanStringArray(metadata.aliases),
      moduleAliases: this.cleanStringArray(metadata.moduleAliases),
    };
  }

  private cleanStringArray(value: unknown): string[] | undefined {
    if (!Array.isArray(value)) return undefined;

    const cleaned = Array.from(
      new Set(
        value
          .filter((entry) => typeof entry === 'string')
          .map((entry) => entry.trim())
          .filter(Boolean),
      ),
    );

    return cleaned.length > 0 ? cleaned : undefined;
  }
}
