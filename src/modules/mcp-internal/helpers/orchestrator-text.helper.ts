export abstract class OrchestratorTextHelpers {
  protected escapeRegExp(value: string): string {
    return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  protected hasUsableParamValue(value: any): boolean {
    if (value === undefined || value === null) return false;
    if (typeof value === 'string' && value.trim() === '') return false;
    if (Array.isArray(value) && value.length === 0) return false;
    return true;
  }

  protected isNumericString(value: string): boolean {
    return /^-?\d+(?:\.\d+)?$/.test(String(value).trim());
  }

  protected normalizeToolName(toolName: string): string {
    return toolName.replace(/[_-]/g, '').toLowerCase();
  }

  protected containsWholeToken(value: string, token: string): boolean {
    if (!value || !token) return false;
    return new RegExp(
      `(^|[^a-z0-9])${this.escapeRegExp(token)}([^a-z0-9]|$)`,
    ).test(value);
  }

  protected tokenizeForToolSelection(value: string): string[] {
    const expanded = value.replace(/([a-z])([A-Z])/g, '$1 $2');

    return this.normalizeSearchText(expanded)
      .split(/[^a-z0-9]+/)
      .filter((term) => term.length > 2);
  }

  protected tokenSimilarity(left: string, right: string): number {
    if (left === right) return 1;
    if (left.length < 3 || right.length < 3) return 0;
    if (left.includes(right) || right.includes(left)) {
      return (
        Math.min(left.length, right.length) /
        Math.max(left.length, right.length)
      );
    }
    if (
      left.length >= 5 &&
      right.length >= 5 &&
      this.commonPrefixLength(left, right) >= 3
    ) {
      return 0.85;
    }

    const distance = this.levenshteinDistance(left, right);
    const similarity = 1 - distance / Math.max(left.length, right.length);
    return similarity >= 0.72 ? similarity : 0;
  }

  protected normalizeSearchText(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  private commonPrefixLength(left: string, right: string): number {
    let index = 0;
    while (
      index < left.length &&
      index < right.length &&
      left[index] === right[index]
    ) {
      index++;
    }
    return index;
  }

  private levenshteinDistance(left: string, right: string): number {
    const previous = Array.from(
      { length: right.length + 1 },
      (_, index) => index,
    );
    const current = Array(right.length + 1).fill(0);

    for (let i = 1; i <= left.length; i++) {
      current[0] = i;
      for (let j = 1; j <= right.length; j++) {
        const cost = left[i - 1] === right[j - 1] ? 0 : 1;
        current[j] = Math.min(
          current[j - 1] + 1,
          previous[j] + 1,
          previous[j - 1] + cost,
        );
      }
      for (let j = 0; j <= right.length; j++) {
        previous[j] = current[j];
      }
    }

    return previous[right.length];
  }
}
