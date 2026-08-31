import { PrismaClient } from '@prisma/client';
import { WorkflowSettingsCodes } from '../../common/constants/workflow';

export async function workflowSettings(prisma: PrismaClient) {
  await prisma.workflowSettings.upsert({
    where: { code: WorkflowSettingsCodes.WORKFLOW_QUEUE_STATUS },
    update: {
      code: WorkflowSettingsCodes.WORKFLOW_QUEUE_STATUS,
      value: 'running',
    },
    create: {
      code: WorkflowSettingsCodes.WORKFLOW_QUEUE_STATUS,
      value: 'running',
    },
  });
}
