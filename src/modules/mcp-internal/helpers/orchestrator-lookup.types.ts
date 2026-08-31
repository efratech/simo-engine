export class LookupAmbiguityError extends Error {
  constructor(
    public readonly toolName: string,
    public readonly paramName: string,
    public readonly query: string,
    public readonly candidates: Array<Record<string, any>>,
  ) {
    super('Multiple lookup candidates found');
    this.name = 'LookupAmbiguityError';
  }
}

export type PendingLookupChoice = {
  toolName: string;
  params: Record<string, any>;
  paramName: string;
  query: string;
  candidates: Array<Record<string, any>>;
  originalMessage: string;
  expiresAt: number;
};
