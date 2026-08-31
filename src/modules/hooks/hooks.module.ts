import { Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { HooksService } from './services/hooks.service';
import { HookSubmissionsService } from './services/hook-submissions.service';
import {
  HooksController,
  HookSubmitController,
} from './controllers/hooks.controller';
import { HookSubmissionsController } from './controllers/hook-submissions.controller';
import { WorkflowEventsQueueModule } from 'src/modules/workflow-events-queue/workflow-events-queue.module';
import { AttachmentsModule } from 'src/modules/attachments/attachments.module';

@Module({
  imports: [PrismaModule, WorkflowEventsQueueModule, AttachmentsModule],
  providers: [HooksService, HookSubmissionsService],
  controllers: [
    HooksController,
    HookSubmissionsController,
    HookSubmitController,
  ],
  exports: [HooksService, HookSubmissionsService],
})
export class HooksModule {}
