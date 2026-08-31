import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CronTime } from 'cron';
import { PrismaService } from 'src/prisma/prisma.service';
import { CronJobsService } from '../../cron-jobs/services/cron-jobs.service';
import { RegisterCronJobDto, SyncCronJobsDto } from '../dto/cron-jobs.dto';

@Injectable()
export class CronJobsSyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cronJobsService: CronJobsService,
  ) {}

  async syncCronJobs(dto: SyncCronJobsDto) {
    const duplicateNames = dto.cronJobs
      .map(({ name }) => name)
      .filter((name, index, names) => names.indexOf(name) !== index);

    if (duplicateNames.length) {
      throw new BadRequestException(
        `Duplicate cron names: ${[...new Set(duplicateNames)].join(', ')}`,
      );
    }

    const existingCronJobs = await this.prisma.cronJob.findMany();
    const existingByName = new Map(
      existingCronJobs.map((cronJob) => [cronJob.name, cronJob]),
    );
    let created = 0;
    let updated = 0;
    let unchanged = 0;

    for (const definition of dto.cronJobs) {
      this.validateFrequency(definition.frequency);
      const existing = existingByName.get(definition.name);
      const resolvedDefinition = {
        ...definition,
        url: this.resolveUrl(definition.url),
        status: existing?.status ?? definition.status ?? true,
        isDefault: definition.isDefault ?? true,
      };

      if (existing && !this.hasChanged(existing, resolvedDefinition)) {
        console.log(`✅ [Sync] → cron-jobs → ${definition.name} → unchanged`);
        unchanged++;
        continue;
      }

      const cronJob = await this.prisma.cronJob.upsert({
        where: { name: definition.name },
        create: {
          ...resolvedDefinition,
          data: definition.data
            ? (definition.data as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
        update: {
          ...resolvedDefinition,
          data: definition.data
            ? (definition.data as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });

      existing ? updated++ : created++;
      console.log(
        `✅ [Sync] → cron-jobs → ${definition.name} → ${existing ? 'updated' : 'created'}`,
      );
      this.cronJobsService.applyPersistedCronJob(cronJob);
    }

    return { success: true, created, updated, unchanged };
  }

  private resolveUrl(url: string): string {
    try {
      return new URL(url).toString();
    } catch {
      if (!process.env.APP_HOST) {
        throw new BadRequestException(
          `APP_HOST is required for relative cron URL "${url}"`,
        );
      }
      return new URL(url, process.env.APP_HOST).toString();
    }
  }

  private validateFrequency(frequency: string): void {
    try {
      new CronTime(frequency);
    } catch (error: any) {
      throw new BadRequestException(
        `Invalid cron frequency "${frequency}": ${error.message}`,
      );
    }
  }

  private hasChanged(
    existing: {
      description: string | null;
      url: string;
      method: string;
      frequency: string;
      data: Prisma.JsonValue | null;
      status: boolean;
      isDefault: boolean;
    },
    definition: RegisterCronJobDto & {
      url: string;
      status: boolean;
      isDefault: boolean;
    },
  ): boolean {
    return (
      existing.description !== (definition.description ?? null) ||
      existing.url !== definition.url ||
      existing.method !== definition.method ||
      existing.frequency !== definition.frequency ||
      existing.isDefault !== definition.isDefault ||
      existing.status !== definition.status ||
      JSON.stringify(existing.data ?? null) !==
        JSON.stringify(definition.data ?? null)
    );
  }
}
