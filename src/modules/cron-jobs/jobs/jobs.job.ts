import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import axios from 'axios';

@Injectable()
export class JobsJob {
  private readonly logger = new Logger(JobsJob.name);

  @Cron(CronExpression.EVERY_MINUTE, { name: 'callCronApi' })
  async callCronApi() {
    try {
      await axios.post(`${process.env.APP_URL}/cron/api`);
    } catch (error: any) {
      this.logger.error(
        ` Error calling cron endpoint ${process.env.APP_URL}/cron/api: ${error.message}`,
      );
    }
  }
}
