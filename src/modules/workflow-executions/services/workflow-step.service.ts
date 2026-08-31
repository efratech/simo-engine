import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import { WorkflowInstanceStepWithInclude } from 'src/common/types/workflow.types';
import { getFlows } from '../helpers/read-step-data';
import { ExitStepService } from './exit-step.service';
import { StartEventService } from './start-event.service';
import { EndEventService } from './end-event.service';
import { TaskService } from './task.service';
import { UserTaskService } from './user-task.service';
import { ReceiveTaskService } from './receive-task.service';
import { ExclusiveGatewayService } from './exclusive-gateway.service';
import { ParallelGatewayService } from './parallel-gateway';
import { StartStepService } from './start-step.service';
import { StartNextStepsService } from './start-next-steps.service';
import { FailedStepService } from './failed-step.service';
import { ManualRetryService } from './manual-retry.service';
import { MultiInstanceService } from './multi-instance.service';
import { SubProcessService } from './sub-process.service';
import { MultiInstanceDecision } from 'src/common/constants/workflow';

@Injectable()
export class WorkflowStepService {
  constructor(
    public readonly prisma: PrismaService,
    private readonly exitStepService: ExitStepService,
    @Inject(forwardRef(() => StartEventService))
    private readonly startEventService: StartEventService,
    private readonly endEventService: EndEventService,
    @Inject(forwardRef(() => TaskService))
    private readonly taskService: TaskService,
    @Inject(forwardRef(() => UserTaskService))
    private readonly userTaskService: UserTaskService,
    @Inject(forwardRef(() => ReceiveTaskService))
    private readonly receiveTaskService: ReceiveTaskService,
    @Inject(forwardRef(() => ExclusiveGatewayService))
    private readonly exclusiveGatewayService: ExclusiveGatewayService,
    @Inject(forwardRef(() => ParallelGatewayService))
    private readonly parallelGatewayService: ParallelGatewayService,
    private readonly startStepService: StartStepService,
    private readonly startNextStepsService: StartNextStepsService,
    @Inject(forwardRef(() => FailedStepService))
    private readonly failedStepService: FailedStepService,
    @Inject(forwardRef(() => ManualRetryService))
    private readonly manualRetryService: ManualRetryService,
    @Inject(forwardRef(() => MultiInstanceService))
    private readonly multiInstanceService: MultiInstanceService,
    @Inject(forwardRef(() => SubProcessService))
    private readonly subProcessService: SubProcessService,
  ) {}

  async executeStartEvent(params: {
    eventPayloadData?: JSON;
    step: WorkflowInstanceStepWithInclude;
  }) {
    return this.startEventService.executeStartEvent(params);
  }

  async executeEndEvent(params: { token: WorkflowInstanceTokenWithInclude }) {
    return this.endEventService.executeEndEvent(params);
  }

  async executeTask(params: { token: WorkflowInstanceTokenWithInclude }) {
    return this.taskService.executeTask(params);
  }

  async executeUserTask(params: { token: WorkflowInstanceTokenWithInclude }) {
    return this.userTaskService.executeUserTask(params);
  }

  async executeReceiveTask(params: {
    token: WorkflowInstanceTokenWithInclude;
  }) {
    return this.receiveTaskService.executeReceiveTask(params);
  }

  async executeSubProcess(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<void> {
    return this.subProcessService.executeSubProcess(params);
  }

  async exitSubProcessBody(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<void> {
    return this.subProcessService.exitSubProcessBody(params);
  }

  async exitStep(params: {
    token: WorkflowInstanceTokenWithInclude;
    data?: {
      tokenStatus?: number;
      allFlowsSkipped?: boolean;
      output?: any;
    };
  }) {
    return this.exitStepService.exitStep(params);
  }

  async startStep(params: {
    workflowInstanceStepId: number;
    token?: WorkflowInstanceTokenWithInclude;
    data?: { input?: any; incomingFlow?: string };
  }) {
    return this.startStepService.startStep(params);
  }

  async executeExclusiveGateway(params: {
    token: WorkflowInstanceTokenWithInclude;
  }) {
    return this.exclusiveGatewayService.executeExclusiveGateway(params);
  }

  async executeParallelGateway(params: {
    token: WorkflowInstanceTokenWithInclude;
  }) {
    return this.parallelGatewayService.executeParallelGateway(params);
  }

  async handleFailedStep(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<void> {
    return this.failedStepService.handleFailedStep(params);
  }

  async handleManualRetry(params: {
    workflowInstanceId: number;
    workflowInstanceStepId: number;
    workflowInstanceTokenId: number;
  }) {
    return this.manualRetryService.handleManualRetry(params);
  }

  async startNextSteps(params: {
    targetFlows: string[];
    token: WorkflowInstanceTokenWithInclude;
    eventPayloadData?: any;
  }): Promise<void> {
    return this.startNextStepsService.startNextSteps(params);
  }

  async getFlows(
    service: { prisma: PrismaService },
    params: {
      token?: WorkflowInstanceTokenWithInclude;
      startEvent?: any;
    },
  ): Promise<{ flows: string[] }> {
    return getFlows(service, params);
  }

  async startIteration(params: {
    token: WorkflowInstanceTokenWithInclude;
    step: { id: number; data: any };
  }): Promise<boolean> {
    return this.multiInstanceService.startIteration(params);
  }

  async exitIteration(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<MultiInstanceDecision> {
    return this.multiInstanceService.exitIteration(params);
  }
}
