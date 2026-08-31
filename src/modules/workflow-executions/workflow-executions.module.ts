import { forwardRef, Module } from '@nestjs/common';
import { WorkflowExecutionsService } from './services/workflow-controller.service';
import { ResumeWorkflowService } from './services/resume-workflow.service';
import { WorkflowResumeJob } from './jobs/workflow-resume.job';
import { WorkflowStepService } from './services/workflow-step.service';
import { ExitStepService } from './services/exit-step.service';
import { StartEventService } from './services/start-event.service';
import { EndEventService } from './services/end-event.service';
import { TaskService } from './services/task.service';
import { UserTaskService } from './services/user-task.service';
import { ReceiveTaskService } from './services/receive-task.service';
import { ExclusiveGatewayService } from './services/exclusive-gateway.service';
import { ParallelGatewayService } from './services/parallel-gateway';
import { StartStepService } from './services/start-step.service';
import { StartNextStepsService } from './services/start-next-steps.service';
import { FailedStepService } from './services/failed-step.service';
import { ManualRetryService } from './services/manual-retry.service';
import { MultiInstanceService } from './services/multi-instance.service';
import { SubProcessService } from './services/sub-process.service';
import { WorkflowStepController } from './controllers/workflow-step.controller';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { HttpModule } from '@nestjs/axios';
import { WorkflowDefinitionsModule } from 'src/modules/workflow-definitions/workflow-definitions.module';
import { WorkflowInstancesModule } from 'src/modules/workflow-instances/workflow-instances.module';

@Module({
  imports: [
    PrismaModule,
    HttpModule,
    forwardRef(() => WorkflowDefinitionsModule),
    forwardRef(() => WorkflowInstancesModule),
  ],
  providers: [
    WorkflowExecutionsService,
    ResumeWorkflowService,
    WorkflowResumeJob,
    WorkflowStepService,
    ApiJwtService,
    ExitStepService,
    StartEventService,
    EndEventService,
    TaskService,
    UserTaskService,
    ReceiveTaskService,
    ExclusiveGatewayService,
    ParallelGatewayService,
    StartStepService,
    StartNextStepsService,
    FailedStepService,
    ManualRetryService,
    MultiInstanceService,
    SubProcessService,
  ],
  controllers: [WorkflowStepController],
  exports: [WorkflowExecutionsService, WorkflowStepService],
})
export class WorkflowExecutionsModule {}
