import {
  Controller,
  Post,
  Delete,
  Get,
  Body,
  Param,
  Logger,
  BadRequestException,
  Put,
} from '@nestjs/common';
import { CronJobsService } from '../services/cron-jobs.service';
import {
  CreateCronJobDto,
  CreateIntervalJobDto,
  CreateTimeoutJobDto,
  JobExistsParamsDto,
  StartJobParamsDto,
  StopJobParamsDto,
  CreatePersistedCronJobDto,
  DeletePersistedCronJobHistoryDto,
  UpdatePersistedCronJobDto,
} from '../dto/cron-jobs.dto';

const CALLBACKS: Record<string, () => void> = {
  logTime: () => console.log(`[${new Date().toISOString()}] Job ran!`),
  notifyAdmin: () => console.log('Notify admin: job executed!'),
  // Add more as needed
};

@Controller('cron-job')
export class CronJobsController {
  private readonly logger = new Logger(CronJobsController.name);

  constructor(private readonly cronJobsService: CronJobsService) {}

  @Post('cron')
  createCronJob(@Body() body: CreateCronJobDto) {
    const callback = CALLBACKS[body.callbackType];
    if (!callback) {
      throw new BadRequestException('Invalid or unsupported callbackType');
    }
    return this.cronJobsService.createCronJob({
      name: body.name,
      cronTime: body.cronTime,
      callback,
    });
  }

  @Post('interval')
  createIntervalJob(@Body() body: CreateIntervalJobDto) {
    const callback = CALLBACKS[body.callbackType];
    if (!callback) {
      throw new BadRequestException('Invalid or unsupported callbackType');
    }
    return this.cronJobsService.createIntervalJob({
      name: body.name,
      milliseconds: body.milliseconds,
      callback,
    });
  }

  @Post('timeout')
  createTimeoutJob(@Body() body: CreateTimeoutJobDto) {
    const callback = CALLBACKS[body.callbackType];
    if (!callback) {
      throw new BadRequestException('Invalid or unsupported callbackType');
    }
    return this.cronJobsService.createTimeoutJob({
      name: body.name,
      milliseconds: body.milliseconds,
      callback,
    });
  }

  @Post('definitions')
  createPersistedCronJob(@Body() body: CreatePersistedCronJobDto) {
    return this.cronJobsService.createPersistedCronJob(body);
  }

  @Get('definitions')
  getPersistedCronJobs() {
    return this.cronJobsService.getPersistedCronJobs();
  }

  @Get('history')
  getPersistedCronJobHistory() {
    return this.cronJobsService.getPersistedCronJobHistory();
  }

  @Delete('history')
  deletePersistedCronJobHistory(@Body() body: DeletePersistedCronJobHistoryDto) {
    return this.cronJobsService.deletePersistedCronJobHistory(body.olderThan);
  }

  @Get('definitions/:id/history')
  getPersistedCronJobHistoryByCronJob(@Param('id') id: string) {
    return this.cronJobsService.getPersistedCronJobHistory(+id);
  }
  @Get('definitions/:id')
  getPersistedCronJob(@Param('id') id: string) {
    return this.cronJobsService.getPersistedCronJob(+id);
  }

  @Put('definitions/:id')
  updatePersistedCronJob(
    @Param('id') id: string,
    @Body() body: UpdatePersistedCronJobDto,
  ) {
    return this.cronJobsService.updatePersistedCronJob(+id, body);
  }

  @Delete('definitions/:id')
  deletePersistedCronJob(@Param('id') id: string) {
    return this.cronJobsService.deletePersistedCronJob(+id);
  }

  @Delete(':type/:name')
  deleteJob(
    @Param('type') type: 'cron' | 'interval' | 'timeout',
    @Param('name') name: string,
  ) {
    return this.cronJobsService.deleteJob({ name, type });
  }

  @Get()
  getAllJobs() {
    return this.cronJobsService.getAllJobs();
  }

  @Get(':cron')
  getCronJobs() {
    return this.cronJobsService.getCronJobs();
  }

  @Get(':type/:name')
  checkJobExists(@Param() params: JobExistsParamsDto) {
    return this.cronJobsService.jobExists({
      name: params.name,
      type: params.type,
    });
  }

  @Post(':type/:name/stop')
  stopJob(@Param() params: StopJobParamsDto) {
    return this.cronJobsService.stopJob({
      name: params.name,
      type: params.type,
    });
  }

  @Post(':type/:name/start')
  startJob(@Param() params: StartJobParamsDto) {
    return this.cronJobsService.startJob({
      name: params.name,
      type: params.type,
    });
  }
}
