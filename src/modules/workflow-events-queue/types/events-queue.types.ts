import { WorkflowEventTimerType } from 'src/common/constants/workflow';

export interface WorkflowEventData {
  workflowId?: number;
  code?: string;
  value?: string;
  type?: WorkflowEventTimerType;
  correlationKey?: string;
}

export interface WorkflowInstanceData {
  stepId: number;
  tokenId: number;
}
