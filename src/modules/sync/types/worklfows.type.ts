import { Action } from 'src/modules/workflow-definitions/types/action.types';
import { Group } from 'src/modules/workflow-definitions/types/group.types';
import { WorkflowRef } from 'src/modules/workflow-definitions/types/ref.types';
import { SyncSignalDto } from 'src/modules/sync/dto/worklfows.dto';

export type DefaultWorkflow = {
  xmlContent: string;
  code: string;
  workflowName: string;
  displayInstances?: boolean;
  deleteOldInstances?: boolean;
  maxNoOfInstances?: number;
};

export type SyncWorkflowsParams = {
  defaultWorkflows?: DefaultWorkflow[];
  workflowGroups?: Group[];
  workflowActions?: Action[];
  workflowRefs?: WorkflowRef[];
  workflowSignals?: SyncSignalDto[];
};
