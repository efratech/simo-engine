import { Body, Controller, Post } from '@nestjs/common';
import { SyncCronJobsDto } from '../dto/cron-jobs.dto';
import { CronJobsSyncService } from '../services/cron-jobs.service';

@Controller('cron-jobs')
export class CronJobsSyncController {
  constructor(private readonly cronJobsSyncService: CronJobsSyncService) {}

  @Post()
  async syncCronJobs(@Body() dto: SyncCronJobsDto) {
    return this.cronJobsSyncService.syncCronJobs(dto);
  }
}
