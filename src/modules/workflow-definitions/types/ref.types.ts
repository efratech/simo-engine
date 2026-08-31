import { Prisma } from '@prisma/client';

export type WorkflowRef = Omit<
  Prisma.WorkflowRefUncheckedCreateInput,
  'id' | 'uuid' | 'createdAt' | 'updatedAt' | 'workflowInstanceRef' | 'workflowEventQueue' | 'workflowData' | 'WorkflowEventMessage'
>;
