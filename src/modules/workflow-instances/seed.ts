import { PrismaClient } from '@prisma/client';
import {
  IoType,
  WorkflowInstanceStatus,
  WorkflowInstanceStepStatus,
  WorkflowInstanceTokenStatus,
} from '../../common/constants/workflow';

export async function createWorkflowInstanceTokens(prisma: PrismaClient) {
  const existingTokensCount = await prisma.workflowInstanceToken.count();

  if (existingTokensCount > 0) return;

  const workflowInstances = await prisma.workflowInstance.findMany({
    where: {
      status: {
        in: [
          WorkflowInstanceStatus.RUNNING,
          WorkflowInstanceStatus.CREATED,
          WorkflowInstanceStatus.FAILED,
        ],
      },
    },
    include: {
      workflowInstanceStep: true,
    },
  });

  if (workflowInstances.length === 0) return;

  const statusMap: Record<number, number> = {
    [WorkflowInstanceStepStatus.RUNNING]: WorkflowInstanceTokenStatus.ACTIVE,
    [WorkflowInstanceStepStatus.WAITING]: WorkflowInstanceTokenStatus.WAITING,
    [WorkflowInstanceStepStatus.FAILED]: WorkflowInstanceTokenStatus.FAILED,
    [WorkflowInstanceStepStatus.COMPLETED]:
      WorkflowInstanceTokenStatus.COMPLETED,
    [WorkflowInstanceStepStatus.APPROVED]:
      WorkflowInstanceTokenStatus.COMPLETED,
    [WorkflowInstanceStepStatus.REJECTED]:
      WorkflowInstanceTokenStatus.COMPLETED,
  };

  const tokens: {
    workflowInstanceId: number;
    workflowInstanceStepId: number;
    status: number;
  }[] = [];

  for (const instance of workflowInstances) {
    if (!instance.currentStepId) continue;

    const currentStep = instance.workflowInstanceStep.find(
      (step) => step.id === instance.currentStepId,
    );

    let targetStatus: number | null = null;

    if (currentStep && currentStep.status !== null) {
      targetStatus = statusMap[currentStep.status];
    }

    if (targetStatus !== null && currentStep) {
      tokens.push({
        workflowInstanceId: instance.id,
        workflowInstanceStepId: currentStep.id,
        status: targetStatus,
      });
    }
  }

  await prisma.workflowInstanceToken.createMany({
    data: tokens,
  });
}

export async function createWorkflowInstanceActivities(prisma: PrismaClient) {
  const instances = await prisma.workflowInstance.findMany({
    where: {
      status: { in: [WorkflowInstanceStatus.RUNNING] },
    },
    include: {
      workflowInstanceStep: { orderBy: { id: 'asc' } },
      workflowInstanceToken: true,
    },
  });

  for (const instance of instances) {
    const token = instance.workflowInstanceToken[0];
    if (!token) continue;

    for (const step of instance.workflowInstanceStep) {
      const stepData = step.data as any;
      const executions = stepData?.executions || [];

      for (const exec of executions) {
        // --- 1. HANDLE INPUT ACTIVITY ---
        const inputData = {
          ...(exec.input || {}),
          status:
            WorkflowInstanceTokenStatus[
              WorkflowInstanceTokenStatus.COMPLETED
            ].toLocaleLowerCase(),
        };

        const existingInput = await prisma.workflowInstanceActivity.findFirst({
          where: {
            workflowInstanceId: instance.id,
            workflowInstanceStepId: step.id,
            workflowInstanceTokenId: token.id,
            io: IoType.INPUT,
          },
        });

        if (!existingInput) {
          await prisma.workflowInstanceActivity.create({
            data: {
              workflowInstanceId: instance.id,
              workflowInstanceStepId: step.id,
              workflowInstanceTokenId: token.id,
              status: WorkflowInstanceTokenStatus.COMPLETED,
              io: IoType.INPUT,
              data: inputData,
            },
          });
        }

        // --- 2. HANDLE OUTPUT ACTIVITY ---
        if (
          step.status !== WorkflowInstanceStepStatus.WAITING &&
          step.status !== WorkflowInstanceStepStatus.SKIPPED
        ) {
          let outputStatus =
            step.status === WorkflowInstanceStepStatus.FAILED
              ? WorkflowInstanceTokenStatus.FAILED
              : WorkflowInstanceTokenStatus.COMPLETED;

          const outputData = {
            ...(exec.output || {}),
            status:
              WorkflowInstanceTokenStatus[outputStatus].toLocaleLowerCase(),
          };

          const existingOutput =
            await prisma.workflowInstanceActivity.findFirst({
              where: {
                workflowInstanceId: instance.id,
                workflowInstanceStepId: step.id,
                workflowInstanceTokenId: token.id,
                io: IoType.OUTPUT,
              },
            });

          if (!existingOutput) {
            await prisma.workflowInstanceActivity.create({
              data: {
                workflowInstanceId: instance.id,
                workflowInstanceStepId: step.id,
                workflowInstanceTokenId: token.id,
                status: outputStatus,
                io: IoType.OUTPUT,
                data: outputData,
              },
            });
          }
        }
      }
    }
  }
}
