import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob as PersistedCronJob, Prisma } from '@prisma/client';
import axios from 'axios';
import { CronJob, CronTime } from 'cron';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CreatePersistedCronJobDto,
  UpdatePersistedCronJobDto,
} from '../dto/cron-jobs.dto';

const CRON_HISTORY_STATUS = {
  SUCCESS: 1,
  FAILED: 2,
} as const;

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

@Injectable()
export class CronJobsService implements OnModuleInit {
  public readonly logger = new Logger(CronJobsService.name);
  private readonly persistedPrefix = 'persisted:';

  constructor(
    public readonly schedulerRegistry: SchedulerRegistry,
    public readonly prisma: PrismaService,
  ) {}

  async onModuleInit(): Promise<void> {
    const cronJobs = await this.prisma.cronJob.findMany({
      where: { status: true },
    });
    let started = 0;

    for (const cronJob of cronJobs) {
      try {
        this.applyPersistedCronJob(cronJob);
        started++;
      } catch (error: any) {
        this.logger.error(
          `Failed to start persisted cron job "${cronJob.name}": ${error.message}`,
        );
      }
    }

    this.logger.log(`Started ${started} persisted cron job(s)`);
  }

  createCronJob(params: {
    name: string;
    cronTime: string;
    callback: () => void;
  }): { success: boolean; message: string } {
    const { name, cronTime, callback } = params;
    try {
      const job = new CronJob(cronTime, callback);
      this.schedulerRegistry.addCronJob(name, job);
      job.start();
      this.logger.log(`Cron job "${name}" created and started`);
      return {
        success: true,
        message: `Cron job "${name}" created and started`,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to create cron job "${name}": ${error.message}`,
      );
      return { success: false, message: error.message };
    }
  }

  createIntervalJob(params: {
    name: string;
    milliseconds: number;
    callback: () => void;
  }): { success: boolean; message: string } {
    const { name, milliseconds, callback } = params;
    try {
      const interval = setInterval(callback, milliseconds);
      this.schedulerRegistry.addInterval(name, interval);
      this.logger.log(`Interval job "${name}" created and started`);
      return {
        success: true,
        message: `Interval job "${name}" created and started`,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to create interval job "${name}": ${error.message}`,
      );
      return { success: false, message: error.message };
    }
  }

  createTimeoutJob(params: {
    name: string;
    milliseconds: number;
    callback: () => void;
  }): { success: boolean; message: string } {
    const { name, milliseconds, callback } = params;
    try {
      const timeout = setTimeout(callback, milliseconds);
      this.schedulerRegistry.addTimeout(name, timeout);
      this.logger.log(`Timeout job "${name}" created and started`);
      return {
        success: true,
        message: `Timeout job "${name}" created and started`,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to create timeout job "${name}": ${error.message}`,
      );
      return { success: false, message: (error as Error).message };
    }
  }

  deleteJob(params: { name: string; type: 'cron' | 'interval' | 'timeout' }): {
    success: boolean;
    message: string;
  } {
    const { name, type } = params;
    try {
      switch (type) {
        case 'cron':
          this.schedulerRegistry.deleteCronJob(name);
          break;
        case 'interval':
          this.schedulerRegistry.deleteInterval(name);
          break;
        case 'timeout':
          this.schedulerRegistry.deleteTimeout(name);
          break;
      }
      this.logger.log(`Job "${name}" of type "${type}" deleted successfully`);
      return {
        success: true,
        message: `Job "${name}" of type "${type}" deleted successfully`,
      };
    } catch (error: any) {
      this.logger.error(`Failed to delete job "${name}": ${error.message}`);
      return { success: false, message: error.message };
    }
  }

  getAllJobs() {
    const cronJobs = Array.from(this.schedulerRegistry.getCronJobs()).map(
      ([name, job]) => ({
        name,
        cronTime: job.cronTime.source,
        lastExecution: job.lastDate(),
        nextExecution: job.nextDate(),
      }),
    );

    const intervals = this.schedulerRegistry.getIntervals().map((name) => ({
      name,
    }));

    const timeouts = this.schedulerRegistry.getTimeouts().map((name) => ({
      name,
    }));

    return {
      cron: cronJobs,
      interval: intervals,
      timeout: timeouts,
    };
  }

  getCronJobs() {
    const cronJobs = Array.from(this.schedulerRegistry.getCronJobs()).map(
      ([name, job]) => ({
        name,
        cronTime: job.cronTime.source,
        lastExecution: job.lastDate(),
        nextExecution: job.nextDate(),
      }),
    );

    return { cron: cronJobs };
  }

  jobExists(params: {
    name: string;
    type: 'cron' | 'interval' | 'timeout';
  }): boolean {
    const { name, type } = params;
    try {
      return this.schedulerRegistry.doesExist(type, name);
    } catch (error: any) {
      this.logger.error(`Error checking job existence: ${error.message}`);
      return false;
    }
  }

  stopJob(params: { name: string; type: 'cron' | 'interval' | 'timeout' }): {
    success: boolean;
    message: string;
  } {
    const { name, type } = params;
    try {
      switch (type) {
        case 'cron':
          this.schedulerRegistry.getCronJob(name).stop();
          break;
        case 'interval':
          clearInterval(this.schedulerRegistry.getInterval(name));
          break;
        case 'timeout':
          clearTimeout(this.schedulerRegistry.getTimeout(name));
          break;
      }
      this.logger.log(`Job "${name}" of type "${type}" stopped successfully`);
      return {
        success: true,
        message: `Job "${name}" of type "${type}" stopped successfully`,
      };
    } catch (error: any) {
      this.logger.error(`Failed to stop job "${name}": ${error.message}`);
      return { success: false, message: error.message };
    }
  }

  startJob(params: { name: string; type: 'cron' | 'interval' | 'timeout' }): {
    success: boolean;
    message: string;
  } {
    const { name, type } = params;
    try {
      if (type === 'cron') {
        this.schedulerRegistry.getCronJob(name).start();
        this.logger.log(`Job "${name}" of type "cron" started successfully`);
        return {
          success: true,
          message: `Job "${name}" of type "cron" started successfully`,
        };
      } else {
        const msg = `${capitalize(type)} jobs cannot be restarted. Please recreate the job.`;
        this.logger.warn(msg);
        return { success: false, message: msg };
      }
    } catch (error: any) {
      this.logger.error(`Failed to start job "${name}": ${error.message}`);
      return { success: false, message: error.message };
    }
  }

  getJob(params: { name: string; type: 'cron' | 'interval' | 'timeout' }): {
    success: boolean;
    message: string;
    job?: CronJob | NodeJS.Timeout;
  } {
    const { name, type } = params;
    try {
      let job: any;
      switch (type) {
        case 'cron':
          job = this.schedulerRegistry.getCronJob(name);
          break;
        case 'interval':
          job = this.schedulerRegistry.getInterval(name);
          break;
        case 'timeout':
          job = this.schedulerRegistry.getTimeout(name);
          break;
      }
      if (!job) {
        throw new Error(`Job "${name}" of type "${type}" not found`);
      }
      return job;
    } catch (error: any) {
      this.logger.error(`Failed to get job "${name}": ${error.message}`);
      return { success: false, message: error.message };
    }
  }

  getCronJob(params: { name: string }): CronJob {
    const job = this.schedulerRegistry.getCronJob(params.name);
    if (!job) {
      throw new Error(`Cron job "${params.name}" not found`);
    }
    return job;
  }

  async updateCronJob(params: {
    name: string;
    newCronTime: string;
  }): Promise<{ success: boolean; message: string }> {
    const { name, newCronTime } = params;
    try {
      const existingJob = this.getCronJob({ name });

      if (existingJob.cronTime.source === newCronTime) {
        return {
          success: true,
          message: `Cron job "${name}" already has the same schedule. No update needed.`,
        };
      }

      existingJob.setTime(new CronTime(newCronTime));
      existingJob.start();

      return {
        success: true,
        message: `Cron job "${name}" schedule updated to "${newCronTime}".`,
      };
    } catch (error: any) {
      this.logger.error(
        `Failed to update cron job "${name}": ${error.message}`,
      );
      return { success: false, message: error.message };
    }
  }

  async createPersistedCronJob(data: CreatePersistedCronJobDto) {
    this.validateFrequency(data.frequency);
    const cronJob = await this.prisma.cronJob.create({
      data: {
        ...data,
        url: this.resolveUrl(data.url),
        status: data.status ?? true,
        data: data.data
          ? (data.data as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      },
    });

    this.applyPersistedCronJob(cronJob);
    return cronJob;
  }

  getPersistedCronJobs() {
    return this.prisma.cronJob.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async getPersistedCronJob(id: number) {
    const cronJob = await this.prisma.cronJob.findUnique({ where: { id } });
    if (!cronJob) throw new NotFoundException(`Cron job ${id} not found`);
    return cronJob;
  }

  async updatePersistedCronJob(id: number, data: UpdatePersistedCronJobDto) {
    const existingCronJob = await this.getPersistedCronJob(id);
    if (
      existingCronJob.isDefault &&
      Object.keys(data).some((field) => field !== 'status')
    ) {
      throw new BadRequestException(
        'Default cron jobs can only be activated or deactivated',
      );
    }

    if (data.frequency) this.validateFrequency(data.frequency);
    const { data: payloadData, ...fields } = data;

    const cronJob = await this.prisma.cronJob.update({
      where: { id },
      data: {
        ...fields,
        ...(data.url ? { url: this.resolveUrl(data.url) } : {}),
        ...(payloadData ? { data: payloadData as Prisma.InputJsonValue } : {}),
      },
    });

    this.applyPersistedCronJob(cronJob);
    return cronJob;
  }

  async deletePersistedCronJob(id: number) {
    const cronJob = await this.getPersistedCronJob(id);
    if (cronJob.isDefault) {
      throw new BadRequestException('Default cron jobs cannot be deleted');
    }

    this.unschedulePersistedCronJob(cronJob.name);
    await this.prisma.cronJob.delete({ where: { id } });
    return { success: true };
  }

  getPersistedCronJobHistory(cronJobId?: number) {
    return this.prisma.cronJobHistory.findMany({
      where: cronJobId ? { cronJobId } : undefined,
      orderBy: { executedAt: 'desc' },
    });
  }

  async deletePersistedCronJobHistory(olderThan: number) {
    if (!Number.isFinite(olderThan) || olderThan <= 0) {
      throw new BadRequestException('olderThan must be a positive number');
    }

    const olderThanDate = new Date();
    olderThanDate.setDate(olderThanDate.getDate() - olderThan);

    const result = await this.prisma.cronJobHistory.deleteMany({
      where: {
        executedAt: {
          lt: olderThanDate,
        },
      },
    });

    return {
      success: true,
      deletedCount: result.count,
      olderThan,
      olderThanDate,
    };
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

  applyPersistedCronJob(cronJob: PersistedCronJob): void {
    this.unschedulePersistedCronJob(cronJob.name);
    if (!cronJob.status) return;

    const job = new CronJob(cronJob.frequency, async () => {
      const startedAt = Date.now();
      try {
        const response = await axios.request({
          url: cronJob.url,
          method: cronJob.method,
          ...(cronJob.method === 'GET'
            ? { params: cronJob.data ?? undefined }
            : { data: cronJob.data ?? undefined }),
          timeout: 300_000,
        });
        await this.createPersistedCronJobHistory(cronJob, {
          status: CRON_HISTORY_STATUS.SUCCESS,
          statusCode: response.status,
          duration: Date.now() - startedAt,
          responseData: response.data,
        });
        this.logger.log(
          `Persisted cron job "${cronJob.name}" executed successfully`,
        );
      } catch (error: any) {
        await this.createPersistedCronJobHistory(cronJob, {
          status: CRON_HISTORY_STATUS.FAILED,
          statusCode: error.response?.status,
          duration: Date.now() - startedAt,
          responseData: error.response?.data,
          error: error.message,
        });
        this.logger.error(
          `Persisted cron job "${cronJob.name}" failed: ${error.message}`,
        );
      }
    });
    this.schedulerRegistry.addCronJob(
      `${this.persistedPrefix}${cronJob.name}`,
      job,
    );
    job.start();
  }

  private async createPersistedCronJobHistory(
    cronJob: PersistedCronJob,
    data: {
      status: number;
      statusCode?: number;
      duration: number;
      responseData?: unknown;
      error?: string;
    },
  ) {
    await this.prisma.cronJobHistory.create({
      data: {
        cronJobId: cronJob.id,
        cronJobName: cronJob.name,
        url: cronJob.url,
        method: cronJob.method,
        frequency: cronJob.frequency,
        status: data.status,
        statusCode: data.statusCode,
        duration: data.duration,
        requestData: this.toJsonValue(cronJob.data),
        responseData: this.toJsonValue(data.responseData),
        error: data.error,
      },
    });
  }

  private toJsonValue(
    value: unknown,
  ): Prisma.InputJsonValue | typeof Prisma.JsonNull {
    if (value === undefined || value === null) return Prisma.JsonNull;

    try {
      return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    } catch {
      return String(value);
    }
  }
  private unschedulePersistedCronJob(name: string): void {
    const persistedName = `${this.persistedPrefix}${name}`;
    if (!this.schedulerRegistry.doesExist('cron', persistedName)) return;
    this.schedulerRegistry.getCronJob(persistedName).stop();
    this.schedulerRegistry.deleteCronJob(persistedName);
  }
}
