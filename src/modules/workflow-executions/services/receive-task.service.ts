import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  IoType,
  WorkflowInstanceActivityStatus,
  WorkflowInstanceTokenStatus,
} from 'src/common/constants/workflow';
import { resolveDynamicFields } from '../helpers/resolve-dynamic-fields';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class ReceiveTaskService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async executeReceiveTask(params: {
    token: WorkflowInstanceTokenWithInclude;
  }) {
    const { token } = params;

    Logger.debug(
      `Executing ${token.workflowInstanceStep?.workflowVersionStep.bpmnStepType} ${token?.workflowInstanceStep?.workflowVersionStep.bpmnStepId} (instance ${token.workflowInstanceId}, token ${token.id})`,
    );

    try {
      const stepData = token?.workflowInstanceStep?.data || {};
      const resolvedStepData = await resolveDynamicFields(
        { prisma: this.prisma },
        {
          fields: stepData as any,
          token,
        },
      );

      const updatedStepData = { ...(stepData as any) };
      const excludedKeys = new Set(['executions', 'incoming', 'outgoing']);

      Object.keys(stepData).forEach((key) => {
        if (excludedKeys.has(key)) return;

        const originalValue = stepData[key];
        const resolvedValue = resolvedStepData[key];

        if (
          typeof originalValue === 'string' &&
          originalValue.includes('$') &&
          originalValue !== resolvedValue
        ) {
          updatedStepData[`${key}Value`] = resolvedValue;
        }
      });

      await this.prisma.workflowInstanceStep.update({
        where: { id: token?.workflowInstanceStep?.id },
        data: { data: updatedStepData },
      });

      const workflowInstanceActivity =
        await this.prisma.workflowInstanceActivity.findFirst({
          where: {
            workflowInstanceId: token.workflowInstanceId,
            workflowInstanceStepId: token.workflowInstanceStepId!,
            workflowInstanceTokenId: token.id,
            io: IoType.INPUT,
          },
          orderBy: { createdAt: 'desc' },
        });

      await this.prisma.workflowInstanceActivity.update({
        where: { id: workflowInstanceActivity?.id || 0 },
        data: {
          data: {
            ...updatedStepData,
            status:
              WorkflowInstanceActivityStatus[
                WorkflowInstanceActivityStatus.COMPLETED
              ].toLowerCase(),
          },
        },
      });

      await this.workflowStepService.exitStep({
        token,
        data: { tokenStatus: WorkflowInstanceTokenStatus.WAITING },
      });
    } catch (error: any) {
      await this.workflowStepService.exitStep({
        token,
        data: {
          tokenStatus: WorkflowInstanceTokenStatus.FAILED,
          output: {
            error: error.message,
            status:
              WorkflowInstanceActivityStatus[
                WorkflowInstanceActivityStatus.FAILED
              ].toLowerCase(),
          },
        },
      });
    }
  }
}
