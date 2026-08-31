import {
  WorkflowInstanceStep,
  WorkflowVersionStep,
  WorkflowInstance,
  WorkflowInstanceRef,
  WorkflowInstanceToken,
} from '@prisma/client';

export interface WorkflowInstanceStepWithInclude extends WorkflowInstanceStep {
  workflowVersionStep: WorkflowVersionStep;
  workflowInstance: WorkflowInstance & {
    workflowInstanceRef: WorkflowInstanceRef[];
  };
}
export interface WorkflowInstanceTokenWithInclude
  extends WorkflowInstanceToken {
  workflowInstanceStep:
    | (WorkflowInstanceStep & {
        workflowVersionStep: WorkflowVersionStep;
      })
    | null;

  workflowInstance?: WorkflowInstance;
}
export interface StepData {
  groupCode: string;
  actionFields?: any;
  actionCode: string;
}
