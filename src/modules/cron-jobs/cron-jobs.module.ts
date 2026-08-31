import { Module } from '@nestjs/common';
import { CronJobsService } from './services/cron-jobs.service';
import { CronJobsController } from './controllers/cron-jobs.controller';
import { PrismaModule } from 'src/prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [CronJobsService],
  controllers: [CronJobsController],
  exports: [CronJobsService],
})
export class CronJobsModule {}
