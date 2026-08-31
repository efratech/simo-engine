import { OrchestratorTextHelpers } from './orchestrator-text.helper';

export abstract class OrchestratorRecordHelpers extends OrchestratorTextHelpers {
  protected resolveRecordValue(record: any, path: string): any {
    if (!record || typeof record !== 'object') return undefined;
    if (!path || path === 'id') return record.id;

    const segments = String(path).split('.').filter(Boolean);
    let current = record;
    for (const segment of segments) {
      if (!current || typeof current !== 'object' || !(segment in current)) {
        return undefined;
      }
      current = current[segment];
    }

    return current;
  }

  protected extractRecords(result: any): any[] {
    const data = result?.data ?? result;

    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    if (data && typeof data === 'object') return [data];

    return [];
  }

  protected getSearchableRecordText(record: any): string {
    if (!record || typeof record !== 'object') return '';

    return [
      record.name,
      record.title,
      record.code,
      record.prefix,
      record.type,
      record.label,
      this.resolveRecordValue(record, 'series.name'),
      this.resolveRecordValue(record, 'series.prefix'),
      this.resolveRecordValue(record, 'newSeries.name'),
      this.resolveRecordValue(record, 'newRegister.name'),
    ]
      .filter((value) => value !== undefined && value !== null)
      .map((value) => String(value))
      .join(' ');
  }
}
