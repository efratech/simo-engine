import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import { IoType } from 'src/common/constants/workflow';
import { BpmnStepType } from 'src/common/constants/workflow';
import { PrismaService } from 'src/prisma/prisma.service';

export async function getFlows(
  service: { prisma: PrismaService },
  params: {
    token?: WorkflowInstanceTokenWithInclude;
    startEvent?: any;
  },
) {
  const { token, startEvent } = params;
  const step = token?.workflowInstanceStep || startEvent;

  if (!step) return { flows: [] };

  const stepData = (step.data as any) || {};
  const bpmnStepType = step.workflowVersionStep?.bpmnStepType;

  let flows: string[] = [];

  if (bpmnStepType === BpmnStepType.EXCLUSIVE_GATEWAY) {
    const lastActivity =
      await service.prisma.workflowInstanceActivity.findFirst({
        where: {
          workflowInstanceStepId: step.id,
          io: IoType.OUTPUT,
          workflowInstanceStep: {
            workflowVersionStep: {
              bpmnStepType: BpmnStepType.EXCLUSIVE_GATEWAY,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

    if (lastActivity) {
      const activityData = (lastActivity.data as any) || {};
      flows = activityData.targetFlows ?? [];
    } else {
      //fallback
      const lastExecution = stepData.executions?.at(-1);
      flows = lastExecution?.output?.takeFlows ?? [];
    }
  } else {
    flows = stepData.outgoing ?? [];
  }

  return {
    flows,
  };
}
