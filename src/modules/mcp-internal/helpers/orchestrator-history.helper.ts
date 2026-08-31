import { OrchestratorPendingLookupHelpers } from './orchestrator-pending-lookup.helper';

export abstract class OrchestratorHistoryHelpers extends OrchestratorPendingLookupHelpers {
  protected readonly maxHistoryMessages = 6;
  protected readonly maxUserHistoryChars = 1200;
  protected readonly maxAssistantHistoryChars = 300;

  protected findLatestUserMessageIndex(
    messages: Array<{ role: string; content: string }>,
    currentMessage: string,
  ): number {
    const normalizedCurrentMessage =
      this.normalizeMessageForComparison(currentMessage);

    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role !== 'user') continue;
      if (
        this.normalizeMessageForComparison(messages[i].content) ===
        normalizedCurrentMessage
      ) {
        return i;
      }
    }

    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') return i;
    }

    return -1;
  }

  protected countPayloadChars(payload: any): number {
    return (payload.messages || []).reduce(
      (total: number, msg: any) => total + String(msg.content || '').length,
      0,
    );
  }

  protected compactConversationHistory(
    messages: Array<{ role: string; content: string }>,
    currentMessage: string,
  ): Array<{ role: string; content: string }> {
    const compacted = messages
      .filter((msg) => msg.role === 'user' || msg.role === 'assistant')
      .slice(-this.maxHistoryMessages)
      .map((msg, index, items) => {
        const isCurrentUserMessage =
          msg.role === 'user' &&
          index === items.length - 1 &&
          msg.content.trim() === currentMessage.trim();

        if (msg.role === 'assistant') {
          return {
            ...msg,
            content: `Raspuns anterior, doar context: ${this.summarizeAssistantHistory(msg.content || '')}`,
          };
        }

        return {
          ...msg,
          content: isCurrentUserMessage
            ? msg.content
            : `Mesaj anterior, doar context: ${this.truncateForHistory(
                msg.content || '',
                this.maxUserHistoryChars,
              )}`,
        };
      });

    if (
      compacted.length === 0 ||
      compacted[compacted.length - 1].role !== 'user' ||
      compacted[compacted.length - 1].content.trim() !== currentMessage.trim()
    ) {
      compacted.push({
        role: 'user',
        content: this.truncateForHistory(
          currentMessage,
          this.maxUserHistoryChars,
        ),
      });
    }

    return compacted;
  }

  private normalizeMessageForComparison(value: string): string {
    return String(value || '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private summarizeAssistantHistory(content: string): string {
    if (!content.trim()) return '';

    if (this.isBulkAssistantResponse(content)) {
      const firstLine = content.split('\n').find((line) => line.trim()) || '';
      return this.truncateForHistory(
        `Raspuns anterior sumarizat: ${firstLine}`,
        this.maxAssistantHistoryChars,
      );
    }

    return this.truncateForHistory(content, this.maxAssistantHistoryChars);
  }

  private isBulkAssistantResponse(content: string): boolean {
    return (
      content.length > this.maxAssistantHistoryChars ||
      /\n\d+\. \*\*/.test(content) ||
      (content.match(/✅/g) || []).length > 1 ||
      (content.match(/\n/g) || []).length > 4
    );
  }

  private truncateForHistory(content: string, maxChars: number): string {
    if (content.length <= maxChars) return content;

    return `${content.substring(0, maxChars).trim()}...`;
  }
}
