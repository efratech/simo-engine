import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ResumeWorkflowService } from '../services/resume-workflow.service';

@Injectable()
export class WorkflowResumeJob {
  private readonly logger = new Logger(WorkflowResumeJob.name);

  private isProcessingResume = false;

  constructor(private readonly workflowResumeService: ResumeWorkflowService) {}

  @Cron(CronExpression.EVERY_MINUTE, { name: 'workflowResumeCron' })
  async handleCronResume() {
    if (this.isProcessingResume) {
      // this.logger.warn(
      //   '⏳ Workflow resume job is already running, skipping this run',
      // );
      return;
    }

    this.isProcessingResume = true;
    // this.logger.log('⏳ Starting workflow resume job');
    const startTime = Date.now();

    try {
      await this.workflowResumeService.resumeOnDatabaseError();
      // const duration = Date.now() - startTime;
      // this.logger.log(
      //   `✅ Workflow resume job completed successfully in ${duration}ms`,
      // );
    } catch (error: any) {
      const duration = Date.now() - startTime;
      this.logger.error(`Workflow resume job failed after ${duration}ms`);
    } finally {
      this.isProcessingResume = false;
    }
  }
}
