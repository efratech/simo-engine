import { OrchestratorRecordHelpers } from './orchestrator-record.helper';

export abstract class OrchestratorResponseHelpers extends OrchestratorRecordHelpers {
  protected mergeParamsForDisplay(
    toolName: string,
    result: any,
    params: Record<string, any>,
  ): any {
    const normalizedTool = toolName.replace(/([A-Z])/g, '_$1').toLowerCase();
    if (
      !(
        normalizedTool.startsWith('update_') ||
        normalizedTool.startsWith('edit_')
      )
    ) {
      return result;
    }

    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      return result;
    }

    return {
      ...params,
      ...result,
    };
  }

  protected isToolResultWrapper(result: any): boolean {
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      return false;
    }

    if (!('data' in result) || 'totalCount' in result) {
      return false;
    }

    const keys = Object.keys(result);
    if (keys.length <= 2) {
      return true;
    }

    const wrapperKeys = new Set(['data', 'message', 'status', 'success']);
    return keys.every((key) => wrapperKeys.has(key));
  }

  protected getUnavailableToolAccessMessage(
    toolName: string | null,
    allTools: Array<{ name: string; module: string | null }>,
    activeModules?: string[],
  ): string | null {
    if (!toolName || !activeModules || activeModules.length === 0) return null;

    const requestedTool = allTools.find(
      (tool) =>
        this.normalizeToolName(tool.name) === this.normalizeToolName(toolName),
    );
    if (!requestedTool?.module) return null;

    const activeModuleSet = new Set(activeModules.map(String));
    return activeModuleSet.has(requestedTool.module)
      ? null
      : 'Nu ai acces la acest modul.';
  }

  protected getUserFacingToolError(): string {
    return 'Nu am putut prelua datele acum. Te rog incearca din nou.';
  }

  protected getUserFacingToolErrorFromException(error: any, _tool?: any): string {
    const message = String(error?.message || '');
    const missingParamsMatch = message.match(
      /Missing required parameter\(s\) for [^:]+:\s*.+$/i,
    );

    if (missingParamsMatch) {
      return 'Nu pot finaliza actiunea deoarece lipsesc cateva campuri obligatorii. Te rog completeaza datele necesare si incearca din nou.';
    }

    return this.getUserFacingToolError();
  }

  protected getUserFacingAiError(): string {
    return 'Nu am putut procesa mesajul acum. Te rog incearca din nou.';
  }

}
