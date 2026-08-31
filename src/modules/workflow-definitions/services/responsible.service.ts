import { Injectable, Logger } from '@nestjs/common';
import { callMainApp } from 'src/common/helpers/callMainApp';

export interface ResponsibleEntry {
  responsibleType?: number | string | null;
  responsibleUserId?: number | string | null;
  responsibleDepartmentId?: number | string | null;
  responsiblePositionId?: number | string | null;
}

export interface ResolvedResponsibleEntry extends ResponsibleEntry {
  responsible?: string | null;
}

@Injectable()
export class ResponsibleService {
  // async getByType(type: string) {
  //   const APP_HOST = process.env.APP_HOST;

  //   const response = await callMainApp({
  //     url: `${APP_HOST}/workflows/api/responsible?type=${type}`,
  //     method: 'GET',
  //   });

  //   if (!response.ok) return [];
  //   return response.data?.data ?? [];
  // }

  private async getStepResponsibles(
    entries: ResponsibleEntry[],
  ): Promise<ResolvedResponsibleEntry[]> {
    if (!entries.length) return entries;

    try {
      const response = await callMainApp({
        url: `/users/api/workflowResponsible`,
        method: 'POST',
        body: entries,
      });

      if (!response.ok || !Array.isArray(response.data)) return entries;
      return response.data as ResolvedResponsibleEntry[];
    } catch (error: any) {
      return entries;
    }
  }

  async enrichWithResponsibles<T extends { data?: any }>(
    steps: T[],
  ): Promise<T[]> {
    if (!steps.length) return steps;

    const indexed = steps
      .map((s, index) => ({
        index,
        entry: {
          responsibleType: s.data?.currentData?.responsibleType ?? null,
          responsibleUserId: s.data?.currentData?.responsibleUserId ?? null,
          responsibleDepartmentId:
            s.data?.currentData?.responsibleDepartmentId ?? null,
          responsiblePositionId:
            s.data?.currentData?.responsiblePositionId ?? null,
        },
      }))
      .filter(({ entry }) => Object.values(entry).some((v) => v != null));

    if (!indexed.length) return steps;

    const resolved = await this.getStepResponsibles(
      indexed.map((i) => i.entry),
    );

    const byIndex = new Map<number, ResolvedResponsibleEntry>();
    indexed.forEach((item, i) => {
      if (resolved[i]) byIndex.set(item.index, resolved[i]);
    });

    return steps.map((s, i) => {
      const r = byIndex.get(i);
      return {
        ...s,
        responsible: r?.responsible ?? null,
        responsibleType: r?.responsibleType ?? null,
      };
    });
  }
}
