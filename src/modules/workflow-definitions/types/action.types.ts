import { Prisma } from '@prisma/client';

export type Actions = {
  id: number;
  code: string;
  name: string;
  icon: string;
  actions: {
    name: string;
    code: string;
    description: string;
    fieldsUrl: string | null;
    fieldsMethod: string | null;
    actionMethod: string;
    actionUrl: string;
  }[];
};

export type Action = Omit<
  Prisma.WorkflowActionUncheckedCreateInput,
  'id' | 'uuid' | 'createdAt' | 'updatedAt'
>;
