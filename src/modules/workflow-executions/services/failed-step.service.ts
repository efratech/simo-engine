import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  IoType,
  WorkflowInstanceActivityStatus,
  WorkflowInstanceTokenStatus,
  WorkflowInstanceStatus,
  BpmnStepType,
} from 'src/common/constants/workflow';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class FailedStepService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async handleFailedStep(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<void> {
    let { token } = params;

    const step = await this.prisma.workflowInstanceStep.findUniqueOrThrow({
      where: { id: token.workflowInstanceStepId! },
      include: { workflowVersionStep: true },
    });

    const onFailure = step ? (step.data as any)?.onFailure : undefined;

    const executionsCount = await this.prisma.workflowInstanceActivity.count({
      where: {
        workflowInstanceStepId: step?.id,
        workflowInstanceTokenId: token.id,
        io: IoType.OUTPUT,
        status: WorkflowInstanceActivityStatus.FAILED,
      },
    });

    if (executionsCount < 3) {
      Logger.warn(
        `Retry token ${token.id} (attempt ${executionsCount + 1}) at step type: ${step?.workflowVersionStep?.bpmnStepType}`,
      );

      token = await this.tokenService.updateToken({
        tokenId: token.id,
        data: { status: WorkflowInstanceTokenStatus.ACTIVE },
      });

      return this.workflowStepService.startStep({
        workflowInstanceStepId: token.workflowInstanceStepId!,
        token,
      });
    }

    if (onFailure === 'continue') {
      Logger.warn(
        `Token ${token.id} max retries reached at step ${step?.workflowVersionStep?.bpmnStepType}: ${step?.workflowVersionStep?.bpmnStepName} (${step?.workflowVersionStep?.bpmnStepId}). onFailure: continue`,
      );

      await this.prisma.workflowInstanceToken.update({
        where: { id: token.id },
        data: { status: WorkflowInstanceTokenStatus.ACTIVE },
      });

      this.workflowStepService.startNextSteps({
        token,
        targetFlows: (step?.data as any)?.outgoing ?? [],
      });
    } else {
      Logger.warn(
        `Token ${token.id} max retries reached at step ${step?.workflowVersionStep?.bpmnStepType}: ${step?.workflowVersionStep?.bpmnStepName} (${step?.workflowVersionStep?.bpmnStepId}). onFailure: ${onFailure || 'default(stop)'}`,
      );

      await this.prisma.workflowInstanceToken.update({
        where: { id: token.id },
        data: { status: WorkflowInstanceTokenStatus.FAILED },
      });

      const activeTokens = await this.prisma.workflowInstanceToken.findMany({
        where: {
          workflowInstanceId: step?.workflowInstanceId,
          status: {
            in: [
              WorkflowInstanceTokenStatus.ACTIVE,
              WorkflowInstanceTokenStatus.MOVING,
            ],
          },
          //a parent parked on a sub-process container is ACTIVE but cannot not count as a live token
          NOT: {
            AND: [
              { status: WorkflowInstanceTokenStatus.ACTIVE },
              {
                workflowInstanceStep: {
                  workflowVersionStep: {
                    bpmnStepType: BpmnStepType.SUB_PROCESS,
                  },
                },
              },
            ],
          },
        },
      });

      if (activeTokens.length === 0) {
        const workflowInstance = await this.prisma.workflowInstance.findUnique({
          where: { id: step?.workflowInstanceId },
        });

        if (workflowInstance?.status !== WorkflowInstanceStatus.FAILED) {
          await this.prisma.workflowInstance.update({
            where: { id: step?.workflowInstanceId },
            data: { status: WorkflowInstanceStatus.FAILED },
          });

          await this.prisma.workflowInstanceToken.updateMany({
            where: {
              workflowInstanceId: step?.workflowInstanceId,
              status: { not: WorkflowInstanceTokenStatus.COMPLETED },
              NOT: {
                AND: [
                  { status: WorkflowInstanceTokenStatus.ACTIVE },
                  {
                    workflowInstanceStep: {
                      workflowVersionStep: {
                        bpmnStepType: BpmnStepType.SUB_PROCESS,
                      },
                    },
                  },
                ],
              },
            },
            data: { status: WorkflowInstanceTokenStatus.FAILED },
          });
        }
      }
    }
  }
}
