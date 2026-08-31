import { forwardRef, Module } from '@nestjs/common';
import { EventsQueueJob } from './jobs/events-queue.job';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { WorkflowDefinitionsModule } from 'src/modules/workflow-definitions/workflow-definitions.module';
import { WorkflowExecutionsModule } from 'src/modules/workflow-executions/workflow-executions.module';
import { HttpModule } from '@nestjs/axios';
import { WorkflowInstancesModule } from 'src/modules/workflow-instances/workflow-instances.module';
import { EventsQueueService } from './services/events-queue.service';
import { ManualEventsService } from './services/manual-events.service';
import { MessageEventsService } from './services/message-events.service';
import { ReceiveTaskEventsService } from './services/receive-task-events.service';
import { SignalEventsService } from './services/signal-events.service';
import { TimerEventsService } from './services/timer-events.service';
import { UserTaskEventsService } from './services/user-task-events.service';
import { EventsQueueController } from './controllers/events-queue.controller';
import { MessageEventsController } from './controllers/message-events.controller';
import { ReceiveTaskEventsController } from './controllers/receive-task-events.controller';
import { SignalEventsController } from './controllers/signal-events.controller';
import { TimerEventsController } from './controllers/timer-events.controller';

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => WorkflowDefinitionsModule),
    HttpModule,
    WorkflowInstancesModule,
    forwardRef(() => WorkflowExecutionsModule),
  ],
  providers: [
    EventsQueueService,
    ManualEventsService,
    MessageEventsService,
    ReceiveTaskEventsService,
    SignalEventsService,
    TimerEventsService,
    UserTaskEventsService,
    ApiJwtService,
    EventsQueueJob,
  ],
  controllers: [
    EventsQueueController,
    MessageEventsController,
    ReceiveTaskEventsController,
    SignalEventsController,
    TimerEventsController,
  ],
  exports: [EventsQueueService, TimerEventsService, MessageEventsService],
})
export class WorkflowEventsQueueModule {}
