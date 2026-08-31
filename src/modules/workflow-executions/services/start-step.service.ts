import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  WorkflowInstanceTokenStatus,
  IoType,
  WorkflowInstanceActivityStatus,
  BpmnStepType,
} from 'src/common/constants/workflow';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import { InstanceXmlService } from 'src/modules/workflow-instances/services/instance-xml.service';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class StartStepService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
    @Inject(forwardRef(() => InstanceXmlService))
    private readonly instanceXmlService: InstanceXmlService,
  ) {}

  async startStep(params: {
    workflowInstanceStepId: number;
    token?: WorkflowInstanceTokenWithInclude;
    data?: { input?: any; incomingFlow?: string };
  }): Promise<void> {
    const { workflowInstanceStepId, data } = params;
    let { token } = params;

    if (token) {
      token = await this.tokenService.updateToken({
        tokenId: token.id,
        data: {
          status: WorkflowInstanceTokenStatus.ACTIVE,
          workflowInstanceStepId,
        },
      });

      await this.prisma.workflowInstanceActivity.create({
        data: {
          workflowInstanceId: token.workflowInstanceId,
          workflowInstanceStepId,
          workflowInstanceTokenId: token.id,
          status: WorkflowInstanceActivityStatus.COMPLETED,
          io: IoType.INPUT,
          data: {
            status:
              WorkflowInstanceActivityStatus[
                WorkflowInstanceActivityStatus.COMPLETED
              ].toLowerCase(),
            ...(data?.incomingFlow && { incomingFlow: data.incomingFlow }),
            ...(data?.input && { ...data.input }),
          },
        },
      });
    }

    const step = await this.prisma.workflowInstanceStep.findUniqueOrThrow({
      where: { id: workflowInstanceStepId },
      include: {
        workflowVersionStep: true,
        workflowInstance: {
          include: { workflowInstanceRef: true },
        },
      },
    });

    await this.instanceXmlService.highlightStep({
      workflowInstanceId: step.workflowInstanceId,
      bpmnStepId: step.workflowVersionStep.bpmnStepId,
      token,
    });

    // Multi-instance(loop) check
    const stepData = step.data as any;
    if (token && stepData?.multiInstance) {
      const proceed = await this.workflowStepService.startIteration({
        token,
        step: { id: step.id, data: stepData },
      });
      if (!proceed) return;
    }

    if (step.workflowVersionStep.bpmnStepType === BpmnStepType.START_EVENT) {
      return this.workflowStepService.executeStartEvent({
        eventPayloadData: data?.input,
        step,
      });
    }

    if (!token) return;

    try {
      switch (step.workflowVersionStep.bpmnStepType) {
        case BpmnStepType.TASK:
          return this.workflowStepService.executeTask({ token });
        case BpmnStepType.END_EVENT:
          return this.workflowStepService.executeEndEvent({ token });
        case BpmnStepType.SUB_PROCESS:
          return this.workflowStepService.executeSubProcess({ token });
        case BpmnStepType.USER_TASK:
          return this.workflowStepService.executeUserTask({ token });
        case BpmnStepType.RECEIVE_TASK:
          return this.workflowStepService.executeReceiveTask({ token });
        case BpmnStepType.EXCLUSIVE_GATEWAY:
          return this.workflowStepService.executeExclusiveGateway({ token });
        case BpmnStepType.PARALLEL_GATEWAY:
          return this.workflowStepService.executeParallelGateway({ token });
        default:
          break;
      }
    } catch {
      return this.workflowStepService.exitStep({
        token,
        data: { tokenStatus: WorkflowInstanceTokenStatus.FAILED },
      });
    }
  }
}
