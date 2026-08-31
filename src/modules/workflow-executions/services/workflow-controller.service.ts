import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { WorkflowInstance } from '@prisma/client';
import { WorkflowStepService } from 'src/modules/workflow-executions/services/workflow-step.service';
import { InstanceStepsService } from 'src/modules/workflow-instances/services/instance-steps.service';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  WorkflowInstanceStepWithInclude,
  WorkflowInstanceTokenWithInclude,
} from 'src/common/types/workflow.types';
import {
  WorkflowInstanceTokenStatus,
  MultiInstanceDecision,
  BpmnStepType,
} from 'src/common/constants/workflow';
@Injectable()
export class WorkflowExecutionsService {
  constructor(
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStep: WorkflowStepService,
    private readonly instanceService: InstanceStepsService,
    private readonly prisma: PrismaService,
  ) {}

  async workflowController({
    workflowInstance,
    restartWorkflowInstance = false,
    eventPayloadData,
    token,
  }: {
    restartWorkflowInstance?: boolean;
    workflowInstance?: WorkflowInstance;
    eventPayloadData?: JSON;
    token?: WorkflowInstanceTokenWithInclude;
  }) {
    let startEvent: WorkflowInstanceStepWithInclude | null = null;

    if (!token || restartWorkflowInstance) {
      startEvent = await this.instanceService.findStartEvent(
        workflowInstance!.id,
      );

      if (!startEvent) return;

      this.workflowStep.startStep({
        workflowInstanceStepId: startEvent.id,
        data: {
          input: eventPayloadData,
        },
      });
    }

    const { flows: targetFlows } = await this.workflowStep.getFlows(
      { prisma: this.prisma },
      {
        token,
        startEvent,
      },
    );

    switch (token?.status) {
      case WorkflowInstanceTokenStatus.WAITING:
      case WorkflowInstanceTokenStatus.ACTIVE:
      case WorkflowInstanceTokenStatus.COMPLETED:
        return;

      case WorkflowInstanceTokenStatus.FAILED:
        return this.workflowStep.handleFailedStep({ token });

      case WorkflowInstanceTokenStatus.MOVING: {
        const stepData = (token.workflowInstanceStep?.data as any) || {};
        const bpmnStepType =
          token.workflowInstanceStep?.workflowVersionStep?.bpmnStepType;

        if (stepData.subProcessId && bpmnStepType === BpmnStepType.END_EVENT) {
          return this.workflowStep.exitSubProcessBody({ token });
        }

        if (stepData.multiInstance) {
          const isNextIteration =
            (await this.workflowStep.exitIteration({ token })) ===
            MultiInstanceDecision.NextIteration;

          if (isNextIteration) {
            return this.workflowStep.startStep({
              workflowInstanceStepId: token.workflowInstanceStepId!,
              token,
            });
          }
        }
        return this.workflowStep.startNextSteps({
          token,
          eventPayloadData,
          targetFlows,
        });
      }
    }
  }
}
