import { OrchestratorMessageDto } from '../dto/orchestrator.dto';
import { generateAiFriendlyResponse } from './generate-ai-friendly-response.helper';
import { normalizeParameters } from './normalize-parameters.helper';
import { LookupAmbiguityError, PendingLookupChoice } from './orchestrator-lookup.types';
import { OrchestratorResponseHelpers } from './orchestrator-response.helper';

export abstract class OrchestratorPendingLookupHelpers extends OrchestratorResponseHelpers {
  protected readonly pendingLookupChoices = new Map<string, PendingLookupChoice>();
  protected readonly pendingLookupChoiceTtlMs = 10 * 60 * 1000;

  protected abstract normalizeParamsFromContext(
    toolName: string | null,
    params: Record<string, any>,
    context?: Record<string, any>,
    userMessage?: string,
  ): Record<string, any>;

  protected abstract hydrateCreateFormPartnerTypes(
    toolName: string | null,
    params: Record<string, any>,
    previousToolResults: any[],
    availableTools: any[],
    token: string,
  ): Promise<Record<string, any>>;

  protected abstract resolveLookupBackedParamValues(
    params: Record<string, any>,
    tool?: any,
    userMessage?: string,
    availableTools?: any[],
    token?: string,
    previousToolResults?: any[],
    trustedParamNames?: string[],
  ): Promise<Record<string, any>>;

  protected abstract fillMissingRequiredParams(
    params: Record<string, any>,
    tool?: any,
    userMessage?: string,
    availableTools?: any[],
    token?: string,
  ): Promise<Record<string, any>>;

  protected abstract normalizeLookupSearchParam(
    tool: any,
    params: Record<string, any>,
  ): Record<string, any>;

  protected async tryExecutePendingLookupChoice(
    dto: OrchestratorMessageDto,
    token: string,
    availableTools: any[],
    apiBase?: string,
  ): Promise<any | null> {
    const key = this.getPendingLookupChoiceKey(token, apiBase);
    const pending = this.pendingLookupChoices.get(key);
    if (!pending) return null;

    if (Date.now() > pending.expiresAt) {
      this.pendingLookupChoices.delete(key);
      return null;
    }

    const choice = this.extractLookupChoice(
      dto.message,
      pending.candidates,
      dto.context,
    );
    if (!choice) return null;

    console.log(
      `Resolved pending lookup choice for ${pending.toolName}.${pending.paramName} with id=${choice.id}`,
    );

    const finalTool = availableTools.find(
      (tool) => tool.name === pending.toolName,
    );
    if (!finalTool) {
      this.pendingLookupChoices.delete(key);
      return {
        result: this.getUserFacingToolError(),
        tool_used: 'error',
        parameters: {},
      };
    }

    let params = {
      ...pending.params,
      [pending.paramName]: choice.id,
    };
    const originalMessage = pending.originalMessage || dto.message;

    try {
      this.pendingLookupChoices.delete(key);
      params = normalizeParameters(params);
      params = this.normalizeLookupSearchParam(finalTool, params);
      params = this.normalizeParamsFromContext(
        finalTool.name,
        params,
        dto.context,
        originalMessage,
      );
      params = await this.hydrateCreateFormPartnerTypes(
        finalTool.name,
        params,
        [],
        availableTools,
        token,
      );
      params = await this.resolveLookupBackedParamValues(
        params,
        finalTool,
        originalMessage,
        availableTools,
        token,
        [],
        [pending.paramName],
      );
      params = await this.fillMissingRequiredParams(
        params,
        finalTool,
        originalMessage,
        availableTools,
        token,
      );

      const result = await finalTool.handler(params, token);
      const actualResult = this.isToolResultWrapper(result)
        ? result.data
        : result;
      const friendlyResponse = generateAiFriendlyResponse(
        finalTool.name,
        this.mergeParamsForDisplay(finalTool.name, actualResult, params),
        finalTool.linkPattern,
      );

      return {
        result: friendlyResponse,
        tool_used: finalTool.name,
        parameters: params,
      };
    } catch (error: any) {
      if (error instanceof LookupAmbiguityError) {
        this.storePendingLookupChoice(token, apiBase, {
          toolName: finalTool.name,
          params,
          paramName: error.paramName,
          query: error.query,
          candidates: error.candidates,
          originalMessage,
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
        `❌ Error executing pending lookup choice for ${finalTool.name}: ${error.message}`,
      );
      return {
        result: this.getUserFacingToolError(),
        tool_used: finalTool.name,
        parameters: params,
      };
    }
  }

  protected storePendingLookupChoice(
    token: string,
    apiBase: string | undefined,
    pending: Omit<PendingLookupChoice, 'expiresAt'>,
  ) {
    this.pendingLookupChoices.set(
      this.getPendingLookupChoiceKey(token, apiBase),
      {
        ...pending,
        expiresAt: Date.now() + this.pendingLookupChoiceTtlMs,
      },
    );
  }

  protected buildLookupAmbiguityMessage(error: LookupAmbiguityError): string {
    const candidateLines = error.candidates
      .slice(0, 5)
      .map((candidate, index) => {
        const label = this.getLookupChoiceLabel(candidate);
        return `${index + 1}. ${label} (id: ${candidate.id})`;
      })
      .join('\n');

    return [
      `Am găsit mai multe rezultate pentru "${error.query}". Alege una dintre opțiuni:`,
      candidateLines,
    ].join('\n');
  }

  protected buildLookupChoiceOptions(error: LookupAmbiguityError) {
    return error.candidates.slice(0, 5).map((candidate, index) => {
      const label = this.getLookupChoiceLabel(candidate);
      const id = candidate.id;

      return {
        type: 'lookup_choice',
        label,
        description: `ID ${id}`,
        value: id,
        id,
        index: index + 1,
        message: `id ${id}`,
        action: {
          type: 'resume_pending_lookup_choice',
          choiceId: id,
          choiceIndex: index + 1,
        },
        record: candidate,
      };
    });
  }

  protected buildLookupChoiceInteraction(
    error: LookupAmbiguityError,
    choices = this.buildLookupChoiceOptions(error),
  ) {
    return {
      type: 'single_choice',
      choiceType: 'lookup_disambiguation',
      prompt: `Am găsit mai multe rezultate pentru "${error.query}". Alege una dintre opțiuni:`,
      submitMode: 'context',
      contextKey: 'selectedChoice',
      choices,
    };
  }

  private getPendingLookupChoiceKey(token: string, apiBase?: string): string {
    return `${apiBase || 'default'}:${this.getStablePendingLookupSubject(token)}`;
  }

  private getStablePendingLookupSubject(token: string): string {
    try {
      const payloadSegment = String(token || '').split('.')[1];
      if (!payloadSegment) return token;

      const payload = JSON.parse(
        Buffer.from(payloadSegment, 'base64url').toString('utf8'),
      );
      const userId = payload?.data?.userId ?? payload?.userId ?? payload?.sub;

      return userId ? `user:${userId}` : token;
    } catch {
      return token;
    }
  }

  private extractLookupChoice(
    message: string,
    candidates: Array<Record<string, any>>,
    context?: Record<string, any>,
  ): { id: string | number; record: Record<string, any> } | null {
    const contextChoice =
      context?.selectedChoice ||
      context?.lookupChoice ||
      context?.choice ||
      context?.selectedId;
    const contextId =
      typeof contextChoice === 'object' && contextChoice !== null
        ? contextChoice.id ?? contextChoice.value
        : contextChoice;
    if (contextId !== undefined && contextId !== null) {
      const fromContext = this.findLookupChoiceByIdOrIndex(
        String(contextId),
        candidates,
      );
      if (fromContext) return fromContext;
    }

    const normalized = String(message || '').trim();
    const idMatch = normalized.match(/\b(?:id\s*)?(\d+)\b/i);
    if (!idMatch) return null;

    return this.findLookupChoiceByIdOrIndex(idMatch[1], candidates);
  }

  private findLookupChoiceByIdOrIndex(
    value: string,
    candidates: Array<Record<string, any>>,
  ): { id: string | number; record: Record<string, any> } | null {
    const numericChoice = Number(value);
    if (!Number.isFinite(numericChoice)) return null;

    const byId = candidates.find(
      (candidate) => Number(candidate?.id) === numericChoice,
    );
    if (byId) {
      return { id: byId.id, record: byId };
    }

    if (numericChoice >= 1 && numericChoice <= candidates.length) {
      const record = candidates[numericChoice - 1];
      if (record?.id !== undefined && record?.id !== null) {
        return { id: record.id, record };
      }
    }

    return null;
  }

  private getLookupChoiceLabel(candidate: Record<string, any>): string {
    return (
      candidate.name ||
      candidate.title ||
      candidate.code ||
      candidate.prefix ||
      candidate.label ||
      this.resolveRecordValue(candidate, 'series.name') ||
      this.resolveRecordValue(candidate, 'series.prefix') ||
      this.resolveRecordValue(candidate, 'newSeries.name') ||
      this.resolveRecordValue(candidate, 'newRegister.name') ||
      'rezultat'
    );
  }
}
