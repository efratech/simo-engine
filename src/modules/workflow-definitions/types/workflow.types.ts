import { Prisma } from '@prisma/client';

export interface WorkflowQueryParams {
  page?: string;
  rowsPerPage?: string;
  search?: string;
  paginated?: string;
  onlyDeleted?: string;
  message?: string;
  refCode?: string;
}
export type CreateWorkflow = Prisma.WorkflowCreateInput & {
  workflowName?: string;
  xmlContent?: string;
};
export type UpdateWorkflow = Prisma.WorkflowUpdateInput & {
  workflowFileId?: number | null;
};
