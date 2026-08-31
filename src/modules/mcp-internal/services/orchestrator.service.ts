import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import axios, { AxiosInstance } from 'axios';
import { configuration } from 'src/config/configuration';
import { ToolRegistry } from '../helpers/tool.registry';
import { OrchestratorMessageDto } from '../dto/orchestrator.dto';
import { ToolsService } from './tools-store.service';
import { fixRoleAlternation } from '../helpers/fix-role-alternation.helper';
import { robustJsonParse } from '../helpers/robust-json-parse.helper';
import {
  normalizeParameterValues,
  normalizeParameters,
} from '../helpers/normalize-parameters.helper';
import { filterToolsByActiveModules } from '../helpers/filter-tools-by-active-modules.helper';
import { generateSystemPrompt } from '../helpers/generate-system-prompt.helper';
import { generateAiFriendlyResponse } from '../helpers/generate-ai-friendly-response.helper';
import { getInactiveModuleAccessMessage } from '../helpers/get-inactive-module-access-message.helper';
import { LookupAmbiguityError } from '../helpers/orchestrator-lookup.types';
import { OrchestratorParamResolutionHelpers } from '../helpers/orchestrator-param-resolution.helper';
import { RagService } from 'src/modules/chatbot/services/rag.service';

@Injectable()
export class OrchestratorService
  extends OrchestratorParamResolutionHelpers
  implements OnModuleInit
{
  private readonly logger = new Logger(OrchestratorService.name);
  protected config = configuration();
  protected client: AxiosInstance = axios.create();
  protected readonly maxHistoryMessages = 6;
  protected readonly maxUserHistoryChars = 1200;
  protected readonly maxAssistantHistoryChars = 300;

  constructor(
    private toolRegistry: ToolRegistry,
    private toolsService: ToolsService,
    protected ragService: RagService,
  ) {
    super();
  }

  onModuleInit() {
    // Tools are loaded by ToolsService.onModuleInit()
    this.logger.debug(
      `✅ OrchestratorService ready — tools loaded by ToolsService`,
    );
  }

  /**
   * processMessage - EXACT 1:1 translation of Python's run_orchestrator()
   * Returns: { result: string, tool_used: string|string[], parameters: any }
   */
  async processMessage(
    dto: OrchestratorMessageDto,
    token: string,
    activeModules?: string[],
    messages?: Array<{ role: string; content: string }>,
    apiBase?: string,
  ) {
    let toolName: string | null = null;
    let params: Record<string, any> = {};

    try {
      console.log(`📨 User message: ${dto.message}`);

      // Filter tools by active modules (same as Python)
      let allTools = this.toolRegistry.getAllTools();
      const availableTools = filterToolsByActiveModules(
        allTools,
        activeModules,
      );
      const activeModuleSet = new Set((activeModules || []).map(String));
      const inaccessibleTools =
        activeModules && activeModules.length > 0
          ? allTools.filter(
              (tool) =>
                tool.module !== null &&
                tool.module !== undefined &&
                !activeModuleSet.has(tool.module),
            )
          : [];

      console.log(
        `🔧 Available tools: ${availableTools.length} / ${allTools.length}`,
      );

      const inactiveModuleAccessMessage = getInactiveModuleAccessMessage(
        dto.message,
        allTools,
        activeModules,
      );
      if (inactiveModuleAccessMessage) {
        console.log(
          `🚫 User requested a tool from an inactive module. Returning access denial.`,
        );
        return {
          result: inactiveModuleAccessMessage,
          tool_used: 'final_answer',
          parameters: { text: inactiveModuleAccessMessage },
        };
      }

      // If apiBase is provided, log it
      if (apiBase) {
        console.log(`🔌 Using custom API base: ${apiBase}`);
        // Set apiBase for tools (same as Python's global API_BASE)
        this.toolsService.setApiBase(apiBase);
      }

      const pendingChoiceResult = await this.tryExecutePendingLookupChoice(
        dto,
        token,
        availableTools,
        apiBase,
      );
      if (pendingChoiceResult) {
        return pendingChoiceResult;
      }

      // ===== BUILD MESSAGE HISTORY (same as Python run_orchestrator) =====
      const isOllamaCloud =
        this.config.ollama.url?.includes('ollama.com') || false;

      let messageHistory: Array<{ role: string; content: string }>;

      if (
        isOllamaCloud &&
        messages &&
        Array.isArray(messages) &&
        messages.length > 0
      ) {
        messageHistory = this.compactConversationHistory(messages, dto.message);
        console.log(
          `📨 Using full conversation history with ${messages.length} messages`,
        );
        messageHistory = fixRoleAlternation(messageHistory);
        console.log(
          `📨 Using full conversation history with ${messageHistory.length} messages (normalized and fixed)`,
        );
      } else {
        messageHistory = [{ role: 'user', content: dto.message }];
        if (isOllamaCloud) {
          console.log(`📨 Using single message (no full history provided)`);
        } else {
          console.log(
            `📨 Using single message for Local Ollama (history disabled)`,
          );
        }
      }

      // ===== OLLAMA CLOUD: Remove leading assistant messages =====
      if (isOllamaCloud) {
        if (
          messageHistory.length > 0 &&
          messageHistory[0].role === 'assistant'
        ) {
          console.log(
            `⚠️ Conversation starts with assistant message, removing it`,
          );
          messageHistory = messageHistory.slice(1);
        }
      }

      // ===== GENERATE SYSTEM PROMPT =====
      let promptTools = await this.selectRelevantPromptTools(
        dto.message,
        availableTools,
      );
      if (isOllamaCloud) {
        promptTools = this.limitPromptToolsForOllamaCloud(
          promptTools,
          dto.message,
        );
      }
      const systemPrompt = generateSystemPrompt(
        dto.message,
        promptTools,
        inaccessibleTools,
      );

      // ===== PREPEND SYSTEM PROMPT TO CURRENT USER MESSAGE (Ollama Cloud) =====
      if (isOllamaCloud) {
        const latestUserMessageIndex = this.findLatestUserMessageIndex(
          messageHistory,
          dto.message,
        );
        let systemPrepended = false;
        const messagesToPatch =
          latestUserMessageIndex >= 0
            ? [messageHistory[latestUserMessageIndex]]
            : messageHistory;

        for (const msg of messagesToPatch) {
          if (msg.role === 'user' && !systemPrepended) {
            msg.content = `${systemPrompt}\n\n${msg.content}`;
            systemPrepended = true;
            console.log(`✅ Prepended system prompt to first user message`);
            break;
          }
        }
        if (!systemPrepended) {
          messageHistory.unshift({
            role: 'user',
            content: `${systemPrompt}\n\n${dto.message}`,
          });
          console.log(
            `⚠️ No user message found, created new user message with system prompt`,
          );
        }
      }

      // ===== BUILD PAYLOAD (same as Python) =====
      let payload: any;
      if (isOllamaCloud) {
        payload = {
          model: this.config.ollama.model,
          messages: messageHistory,
          stream: false,
        };
      } else {
        payload = {
          model: this.config.ollama.model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...messageHistory,
          ],
          stream: false,
          options: { temperature: 0.2 },
          keep_alive: '24h',
        };
      }

      // ===== DEBUG: Print payload structure =====
      console.log(`🔍 PAYLOAD DEBUG - Message roles:`);
      for (let i = 0; i < payload.messages.length; i++) {
        const msg = payload.messages[i];
        const role = msg.role || 'unknown';
        const contentPreview =
          (msg.content || '').length > 200
            ? `${msg.content.substring(0, 200)}...`
            : msg.content;
        console.log(`   [${i}] role='${role}' content='${contentPreview}'`);
      }
      console.log('AI provider request details:', {
        provider: isOllamaCloud ? 'ollama-cloud' : 'ollama-local',
        url: this.config.ollama.url,
        model: this.config.ollama.model,
        timeoutMs: 300000,
        hasApiKey: !!this.config.ollama.apiKey,
        payload: {
          model: payload.model,
          stream: payload.stream,
          keepAlive: payload.keep_alive,
          options: payload.options,
          messageCount: payload.messages?.length || 0,
          systemPromptChars: systemPrompt.length,
          totalPayloadChars: this.countPayloadChars(payload),
          messages: (payload.messages || []).map((msg: any, index: number) => ({
            index,
            role: msg.role,
            chars: String(msg.content || '').length,
            lineCount: String(msg.content || '').split(/\r?\n/).length,
          })),
        },
      });

      // ===== PREPARE HEADERS =====
      const headers: any = { 'Content-Type': 'application/json' };
      if (isOllamaCloud && this.config.ollama.apiKey) {
        headers['Authorization'] = `Bearer ${this.config.ollama.apiKey}`;
        console.log(`🔐 Using Ollama Cloud authentication`);
      }

      console.log(`📡 Sending to: ${this.config.ollama.url}`);

      // ===== CALL OLLAMA =====
      let response: any;
      try {
        response = await this.client.post(this.config.ollama.url, payload, {
          headers,
          timeout: 300000,
        });
      } catch (error: any) {
        console.error('❌ AI provider request failed before model output:', {
          code: error.code,
          status: error.response?.status,
          statusText: error.response?.statusText,
          message: error.response?.data || error.message,
          model: this.config.ollama.model,
          url: this.config.ollama.url,
          messageCount: payload.messages?.length,
        });

        if (isOllamaCloud && payload.messages?.length > 1) {
          try {
            console.log(
              '🔁 Retrying Ollama Cloud request with current message only',
            );
            response = await this.client.post(
              this.config.ollama.url,
              {
                ...payload,
                messages: [
                  {
                    role: 'user',
                    content: `${systemPrompt}\n\n${dto.message}`,
                  },
                ],
              },
              {
                headers,
                timeout: 300000,
              },
            );
          } catch (retryError: any) {
            console.error('❌ AI provider retry failed:', {
              code: retryError.code,
              status: retryError.response?.status,
              statusText: retryError.response?.statusText,
              message: retryError.response?.data || retryError.message,
              model: this.config.ollama.model,
              url: this.config.ollama.url,
            });
          }
        }

        if (response) {
          // Continue below with the retry response.
        } else if (error.code === 'ECONNREFUSED') {
          const errorMsg = !isOllamaCloud
            ? 'Rulează `ollama serve` în terminal'
            : 'Verifică API key și URL';
          return {
            result: this.getUserFacingAiError(),
            tool_used: 'error',
            parameters: {},
          };
        } else if (
          error.code === 'ETIMEDOUT' ||
          error.code === 'ECONNABORTED'
        ) {
          return {
            result:
              '⏱️ Timeout: Serviciul AI nu răspunde. Verifică conexiunea și dacă serviciul rulează.',
            tool_used: 'error',
            parameters: {},
          };
        } else {
          return {
            result: this.getUserFacingAiError(),
            tool_used: 'error',
            parameters: {},
          };
        }
      }

      const raw = (response.data.message?.content || '').trim();
      console.log(`🧠 MODEL OUTPUT: ${raw}`);

      // ===== PARSE JSON (using robustJsonParse) =====
      let decision: any;
      try {
        decision = robustJsonParse(raw);
        console.log(
          `✅ Parsed decision: ${JSON.stringify(decision).substring(0, 100)}`,
        );
      } catch (parseError) {
        console.error('❌ Failed to parse JSON:', parseError);
        decision = { tool: 'final_answer', parameters: { text: raw } };
      }
      decision = this.repairUnavailableFinalAnswerToolSelection(
        decision,
        dto.message,
        availableTools,
      );
      decision = this.repairSingleDuplicateTargetToolSelection(
        decision,
        dto.message,
        availableTools,
      );
      decision = this.repairSingleCreateTargetToolSelection(
        decision,
        dto.message,
        availableTools,
      );
      decision = this.repairSingleLookupOnlyMutationToolSelection(
        decision,
        dto.message,
        availableTools,
      );

      // ===== HANDLE MULTIPLE TOOLS (same as Python) =====
      if (decision.tools && Array.isArray(decision.tools)) {
        decision.tools = this.appendInferredAttachedFileUploadTools(
          decision.tools,
          dto.message,
        );
        decision.tools = this.appendInferredAssignmentMutationTools(
          decision.tools,
          dto.message,
        );
        decision.tools = this.appendInferredLookupOnlyMutationTool(
          decision.tools,
          dto.message,
          availableTools,
        );
        decision.tools = this.repairRecordCreateToolSelection(
          decision.tools,
          dto.message,
          availableTools,
        );
        decision.tools = this.repairCreateTargetToolSelection(
          decision.tools,
          dto.message,
          availableTools,
        );
        decision.tools = this.repairDuplicateTargetToolSelection(
          decision.tools,
          dto.message,
          availableTools,
        );
        decision.tools = await this.expandGeneratedCreateParameterValues(
          decision.tools,
          dto.message,
          availableTools,
        );
        decision.tools = this.insertLookupBeforeCreateTools(
          decision.tools,
          dto.message,
          availableTools,
        );
        console.log(`🔧 Multiple tools detected!`);

        const allResults: string[] = [];
        const allToolsUsed: string[] = [];
        const allParameters: any[] = [];
        const previousToolResults: any[] = [];
        let hadToolExecutionError = false;

        for (let i = 0; i < decision.tools.length; i++) {
          const toolConfig = decision.tools[i];
          const currentToolName = toolConfig.tool;
          let currentParams = toolConfig.parameters || {};

          console.log(
            `🔧 [${i + 1}/${decision.tools.length}] Executing tool: ${currentToolName}`,
          );
          console.log(`📋 Parameters: ${JSON.stringify(currentParams)}`);

          if (!currentToolName) continue;

          if (
            hadToolExecutionError &&
            this.hasResultPathReference(currentParams)
          ) {
            allResults.push(this.getUserFacingToolError());
            allToolsUsed.push(currentToolName);
            allParameters.push(currentParams);
            continue;
          }
          if (hadToolExecutionError && currentToolName === 'final_answer') {
            continue;
          }
          if (
            currentToolName === 'final_answer' &&
            previousToolResults.some(
              (previousResult) => previousResult.toolName !== 'final_answer',
            )
          ) {
            continue;
          }

          const tool = availableTools.find((t) => t.name === currentToolName);
          if (!tool) {
            const unavailableToolAccessMessage =
              this.getUnavailableToolAccessMessage(
                currentToolName,
                allTools,
                activeModules,
              );
            if (unavailableToolAccessMessage) {
              allResults.push(unavailableToolAccessMessage);
              allToolsUsed.push('final_answer');
              allParameters.push({ text: unavailableToolAccessMessage });
              continue;
            }

            console.log(
              `❌ Unknown or empty tool: ${currentToolName}, skipping...`,
            );
            continue;
          }

          try {
            // Normalize parameters
            currentParams = normalizeParameters(currentParams);
            currentParams = this.normalizeLookupSearchParam(
              tool,
              currentParams,
            );
            currentParams = this.resolveParamsFromPreviousToolResults(
              currentParams,
              previousToolResults,
              tool,
              dto.message,
            );
            currentParams = await this.resolveLookupBackedParamValues(
              currentParams,
              tool,
              dto.message,
              availableTools,
              token,
              previousToolResults,
            );
            currentParams = this.ensureGeneratedPrefixIsUniqueEnough(
              currentParams,
              tool,
              dto.message,
            );
            currentParams = this.normalizeParamsFromContext(
              currentToolName,
              currentParams,
              dto.context,
              dto.message,
            );
            currentParams = await this.hydrateCreateFormPartnerTypes(
              currentToolName,
              currentParams,
              previousToolResults,
              availableTools,
              token,
            );
            currentParams = await this.fillMissingRequiredParams(
              currentParams,
              tool,
              dto.message,
              availableTools,
              token,
            );
            currentParams = normalizeParameterValues(currentParams, tool);

            const unresolvedPathParam =
              this.findUnresolvedResultPathParam(currentParams);
            if (unresolvedPathParam) {
              throw new Error(
                `Could not resolve parameter ${unresolvedPathParam.key} from previous tool result path '${unresolvedPathParam.value}'`,
              );
            }

            // Call handler DIRECTLY (same as Python - no ToolService wrapping)
            let result = await tool.handler(currentParams, token);

            if (currentToolName === 'getPartnerTypesForForms') {
              const hasSearch =
                typeof currentParams.search === 'string' &&
                currentParams.search.trim().length > 0;
              const records = this.extractRecords(result);

              if (hasSearch && records.length === 0) {
                const fallbackParams: Record<string, any> = {
                  ...currentParams,
                };
                delete fallbackParams.search;
                if (
                  !Object.prototype.hasOwnProperty.call(
                    fallbackParams,
                    'active',
                  )
                ) {
                  fallbackParams.active = true;
                }

                console.log(
                  'No partner types matched search; retrying getPartnerTypesForForms without search',
                );

                const fallbackResult = await tool.handler(
                  fallbackParams,
                  token,
                );
                const fallbackRecords = this.extractRecords(fallbackResult);

                if (fallbackRecords.length > 0) {
                  result = fallbackResult;
                  currentParams = fallbackParams;
                  console.log(
                    `Fallback getPartnerTypesForForms returned ${fallbackRecords.length} records`,
                  );
                }
              }
            }

            previousToolResults.push({
              toolName: currentToolName,
              params: currentParams,
              result,
            });
            console.log(
              `✅ Tool ${currentToolName} result: ${JSON.stringify(result).substring(0, 100)}`,
            );

            if (
              this.isLookupToolBeforeMutation(
                currentToolName,
                i,
                decision.tools,
              )
            ) {
            } else if (currentToolName !== 'final_answer') {
              // Unwrap if tool service wrapped it
              let actualResult = result;
              if (this.isToolResultWrapper(result)) {
                actualResult = result.data;
              }
              const friendlyResponse = generateAiFriendlyResponse(
                currentToolName,
                this.mergeParamsForDisplay(
                  currentToolName,
                  actualResult,
                  currentParams,
                ),
                tool.linkPattern,
              );
              allResults.push(friendlyResponse);
            } else {
              allResults.push(result);
            }

            allToolsUsed.push(currentToolName);
            allParameters.push(currentParams);
          } catch (error: any) {
            if (error instanceof LookupAmbiguityError) {
              this.storePendingLookupChoice(token, apiBase, {
                toolName: currentToolName,
                params: currentParams,
                paramName: error.paramName,
                query: error.query,
                candidates: error.candidates,
                originalMessage: dto.message,
              });
              const message = this.buildLookupAmbiguityMessage(error);
              const choices = this.buildLookupChoiceOptions(error);
              return {
                result: message,
                tool_used: 'final_answer',
                interaction: this.buildLookupChoiceInteraction(error, choices),
                parameters: {
                  text: message,
                  needsUserChoice: true,
                  choiceType: 'lookup_disambiguation',
                  toolName: error.toolName,
                  paramName: error.paramName,
                  query: error.query,
                  candidates: error.candidates,
                  choices,
                  quickReplies: choices,
                },
              };
            }
            console.error(
              `❌ Error executing tool ${currentToolName}: ${error.message}`,
            );
            hadToolExecutionError = true;
            allResults.push(
              this.getUserFacingToolErrorFromException(error, tool),
            );
            allToolsUsed.push(currentToolName);
            allParameters.push(currentParams);
          }
        }

        if (allResults.length > 0) {
          const combinedResult = allResults.join('\n\n');
          return {
            result: combinedResult,
            tool_used: allToolsUsed,
            parameters: allParameters,
          };
        } else {
          return {
            result:
              '❌ Nu s-a putut executa niciun tool din lista specificată.',
            tool_used: 'error',
            parameters: {},
          };
        }
      }

      // ===== HANDLE SINGLE TOOL (same as Python) =====
      toolName = decision.tool;
      params = decision.parameters || {};

      // If tool is None or empty, default to final_answer
      if (!toolName) {
        toolName = 'final_answer';
        if (!params.text) {
          params = { text: raw };
        }
      }

      // Special handling for final_answer with empty parameters
      if (
        toolName === 'final_answer' &&
        (!params || !Object.values(params).some((v) => v))
      ) {
        params = { text: raw };
      }

      console.log(`🔧 Tool selected: ${toolName}`);
      console.log(`📋 Parameters: ${JSON.stringify(params)}`);

      // Check if tool exists
      const tool = availableTools.find((t) => t.name === toolName);
      if (!tool) {
        const unavailableToolAccessMessage =
          this.getUnavailableToolAccessMessage(
            toolName,
            allTools,
            activeModules,
          );
        if (unavailableToolAccessMessage) {
          return {
            result: unavailableToolAccessMessage,
            tool_used: 'final_answer',
            parameters: { text: unavailableToolAccessMessage },
          };
        }

        toolName = 'final_answer';
        params = { text: raw };
      }

      // Normalize parameters
      params = normalizeParameters(params);

      const contextFiles = Array.isArray(dto.context?.uploadedAttachedFiles)
        ? dto.context.uploadedAttachedFiles
        : [];
      const hasUploadedFiles = contextFiles.length > 0;

      if (
        toolName === 'final_answer' &&
        (hasUploadedFiles || this.isAttachedFileAddIntent(dto.message))
      ) {
        const uploadedFileId = hasUploadedFiles
          ? Number(contextFiles[0]?.fileId)
          : this.extractUploadedFileIdFromMessage(dto.message);
        if (
          uploadedFileId &&
          Number.isFinite(uploadedFileId) &&
          uploadedFileId > 0
        ) {
          toolName = 'uploadFile';
          params = { existingFileId: uploadedFileId };
          console.log(
            `Attached file add intent detected; using uploadFile with existingFileId ${uploadedFileId}`,
          );
        }
      }

      console.log(`⚡ Executing tool: ${toolName}`);

      // Find the tool again after possible reassignment
      const finalTool = availableTools.find((t) => t.name === toolName);
      const expandedSingleToolPlan =
        await this.expandGeneratedCreateParameterValues(
          [{ tool: toolName, parameters: params }],
          dto.message,
          availableTools,
        );
      if (expandedSingleToolPlan[0]?.parameters) {
        params = expandedSingleToolPlan[0].parameters;
      }
      params = this.normalizeLookupSearchParam(finalTool, params);
      if (!finalTool) {
        return {
          result: raw,
          tool_used: 'final_answer',
          parameters: { text: raw },
        };
      }
      try {
        params = this.normalizeParamsFromContext(
          toolName,
          params,
          dto.context,
          dto.message,
        );
        params = await this.hydrateCreateFormPartnerTypes(
          toolName,
          params,
          [],
          availableTools,
          token,
        );
        params = await this.resolveLookupBackedParamValues(
          params,
          finalTool,
          dto.message,
          availableTools,
          token,
        );
        params = await this.fillMissingRequiredParams(
          params,
          finalTool,
          dto.message,
          availableTools,
          token,
        );
        params = normalizeParameterValues(params, finalTool);

        // Call handler DIRECTLY (same as Python)
        const result = await finalTool.handler(params, token);
        console.log(
          `✅ Tool result: ${JSON.stringify(result).substring(0, 200)}`,
        );
        console.log(`📊 Result type: ${typeof result}`);

        // For final_answer, return the result directly
        if (toolName === 'final_answer') {
          console.log('📋 final_answer - returning result directly');
          return {
            result: result,
            tool_used: toolName,
            parameters: params,
          };
        }

        // For all other tools, generate a friendly AI response
        console.log('🤖 Generating AI-powered friendly response...');

        // Unwrap if needed (tool handlers may return { data: ... })
        let actualResult = result;
        if (this.isToolResultWrapper(result)) {
          actualResult = result.data;
          console.log(`🎁 Unwrapped result from wrapper`);
        }

        const friendlyResponse = generateAiFriendlyResponse(
          finalTool.name,
          this.mergeParamsForDisplay(finalTool.name, actualResult, params),
          finalTool.linkPattern,
        );
        console.log(
          `🎨 Formatted response: ${friendlyResponse.substring(0, 200)}`,
        );

        return {
          result: friendlyResponse,
          tool_used: toolName,
          parameters: params,
        };
      } catch (error: any) {
        if (error instanceof LookupAmbiguityError) {
          this.storePendingLookupChoice(token, apiBase, {
            toolName,
            params,
            paramName: error.paramName,
            query: error.query,
            candidates: error.candidates,
            originalMessage: dto.message,
          });
          const message = this.buildLookupAmbiguityMessage(error);
          const choices = this.buildLookupChoiceOptions(error);
          return {
            result: message,
            tool_used: 'final_answer',
            interaction: this.buildLookupChoiceInteraction(error, choices),
            parameters: {
              text: message,
              needsUserChoice: true,
              choiceType: 'lookup_disambiguation',
              toolName: error.toolName,
              paramName: error.paramName,
              query: error.query,
              candidates: error.candidates,
              choices,
              quickReplies: choices,
            },
          };
        }
        console.error(`❌ Error executing tool ${toolName}: ${error.message}`);
        return {
          result: this.getUserFacingToolErrorFromException(error, finalTool),
          tool_used: toolName,
          parameters: params,
        };
      }
    } catch (error: any) {
      const errorMsg =
        error.response?.data?.message || error.response?.data || error.message;
      console.error('❌ Orchestrator error:', {
        message: errorMsg,
        status: error.response?.status,
        toolName: toolName,
        params: params,
        fullError: error.response?.data,
      });
      return {
        result: this.getUserFacingAiError(),
        tool_used: 'error',
        parameters: {},
      };
    }
  }

  private async expandGeneratedCreateParameterValues(
    tools: Array<{ tool?: string; parameters?: Record<string, any> }>,
    userMessage: string,
    availableTools: any[] = [],
  ): Promise<Array<{ tool?: string; parameters?: Record<string, any> }>> {
    if (!Array.isArray(tools) || tools.length === 0) return tools;
    if (!this.hasGenerativeParameterIntent(userMessage)) return tools;

    const createTargets = tools
      .map((entry, index) => ({
        entry,
        index,
        tool: availableTools.find((tool) => tool.name === entry?.tool),
      }))
      .filter(({ entry, tool }) => {
        const toolName = String(entry?.tool || '');
        return /^create/i.test(toolName) && tool?.parameters;
      })
      .map((target) => ({
        ...target,
        titleParam: this.getCreativeTitleParamName(
          target.tool,
          target.entry.parameters,
        ),
      }))
      .filter((target) => !!target.titleParam);

    if (createTargets.length === 0) return tools;

    const patchPrompt = [
      'You repair tool-call parameters before execution.',
      'The user is asking the AI to generate or complete values, not to copy category words literally.',
      'Return exactly one JSON object with this shape: {"tools":[{"index":0,"parameters":{"name":"Concrete value"}}]}.',
      'Rules:',
      '- Keep tool order and indexes from the provided tool calls.',
      '- Only include parameters that need creative/generated text.',
      '- Do not use generic category words like "celebritati", "orase", "produse", "random", or "test" as the final value when the user asked for names/titles/descriptions from that category.',
      '- Generate distinct concrete values that satisfy the user request.',
      '- Do not invent IDs or change lookup parameters.',
      '',
      `User request: ${userMessage}`,
      `Tool calls: ${JSON.stringify(
        createTargets.map((target) => ({
          index: target.index,
          tool: target.entry.tool,
          titleParam: target.titleParam,
          parameters: target.entry.parameters || {},
        })),
      )}`,
    ].join('\n');

    try {
      const isOllamaCloud =
        this.config.ollama.url?.includes('ollama.com') || false;
      const headers: any = { 'Content-Type': 'application/json' };
      if (isOllamaCloud && this.config.ollama.apiKey) {
        headers['Authorization'] = `Bearer ${this.config.ollama.apiKey}`;
      }

      const response = await this.client.post(
        this.config.ollama.url,
        {
          model: this.config.ollama.model,
          messages: [{ role: 'user', content: patchPrompt }],
          stream: false,
          options: { temperature: 0.2 },
          keep_alive: '24h',
        },
        {
          headers,
          timeout: 60000,
        },
      );

      const raw = (response.data.message?.content || '').trim();
      if (!raw) return tools;

      const patch = robustJsonParse(raw);
      const patchEntries = Array.isArray(patch?.tools) ? patch.tools : [];
      if (patchEntries.length === 0) return tools;

      const nextTools = tools.map((entry) => ({
        ...entry,
        parameters: { ...(entry.parameters || {}) },
      }));

      for (const patchEntry of patchEntries) {
        const index = Number(patchEntry?.index);
        if (
          !Number.isInteger(index) ||
          index < 0 ||
          index >= nextTools.length
        ) {
          continue;
        }

        const tool = availableTools.find(
          (candidate) => candidate.name === nextTools[index]?.tool,
        );
        const allowedParams = new Set(Object.keys(tool?.parameters || {}));
        const paramsPatch = patchEntry?.parameters || {};

        for (const [key, value] of Object.entries(paramsPatch)) {
          if (!allowedParams.has(key)) continue;
          if (typeof value !== 'string' || value.trim() === '') continue;
          nextTools[index].parameters![key] = value.trim();
        }
      }

      console.log('Expanded generative create parameters before execution');
      return nextTools;
    } catch (error: any) {
      console.warn(
        `Generated parameter expansion failed, using original tool params: ${error.message}`,
      );
      return tools;
    }
  }

  private hasGenerativeParameterIntent(message: string): boolean {
    const normalized = this.normalizeSearchText(String(message || ''));
    return (
      /\b(nume|titlu|titluri|subiect|descriere|continut|content|name|names|title|titles|description)\s+(?:de|despre|din|cu|of|about|from)\b/.test(
        normalized,
      ) ||
      /\b(genereaza|completeaza|aleator|aleatoare|random|inventat|inventate|invent|generate|auto fill|complete)\b/.test(
        normalized,
      )
    );
  }

  private getCreativeTitleParamName(
    tool: any,
    params: Record<string, any> = {},
  ): string | null {
    const paramNames = new Set(Object.keys(tool?.parameters || {}));
    for (const name of ['name', 'title', 'subject', 'description']) {
      if (
        paramNames.has(name) ||
        Object.prototype.hasOwnProperty.call(params, name)
      ) {
        return name;
      }
    }

    return null;
  }

  getAvailableTools() {
    return {
      status: 'success',
      tools: this.toolRegistry.getMetadata(),
    };
  }
}
