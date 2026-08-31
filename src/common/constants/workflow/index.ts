export enum WorkflowInstanceStatus {
  CREATED = 1,
  RUNNING = 2,
  COMPLETED = 3,
  FAILED = 4,
}
export enum WorkflowInstanceStepStatus {
  CREATED = 1,
  RUNNING = 2,
  WAITING = 3,
  APPROVED = 4,
  REJECTED = 5,
  COMPLETED = 6,
  SKIPPED = 7,
  FAILED = 8,
  FAILED_BUT_SKIPPED = 9,
}
export enum WorkflowRefType {
  WORKFLOW = 1,
}
export enum WorkflowEventType {
  MANUAL = 1,
  SIGNAL = 2,
  TIMER = 3,
  MESSAGE = 4,
  RECEIVE_TASK = 5,
  USER_TASK = 6,
}

export enum WorkflowEventQueueStatus {
  NEW = 1,
  ERROR = 2,
  PROCESSING = 3,
}

export enum WorkflowSettingsCodes {
  WORKFLOW_QUEUE_STATUS = 'workflow-queue-status',
}
export enum WorkflowEventTimerType {
  DATE = 1,
  CYCLE = 2,
}

export enum WorkflowInstanceStepType {
  USER_TASK_TYPE_APPROVAL = 'Approval',
  USER_TASK_TYPE_TASK = 'Task',
  USER_TASK_TYPE_SIGNATURE = 'Signature',
  USER_TASK = 'userTask',
}

export enum EngineStatus {
  ONLINE = 'Online',
  OFFLINE = 'Offline',
}
export enum RefCode {
  Workflow = 'a1e4c5b3',
  WorkflowInstance = '3ccd6c1a',
  WorkflowQueue = '07b712ef',
  WorkflowSignal = '1bb90455',
  WorkflowTimer = '80a13c61',
  WorkflowMessage = 'cc90be8d',
  Hook = 'aa85f0c0',
  Integration = 'a9a6606e',
}

export enum BpmnStepType {
  START_EVENT = 'startEvent',
  END_EVENT = 'endEvent',
  EXCLUSIVE_GATEWAY = 'exclusiveGateway',
  USER_TASK = 'userTask',
  TASK = 'task',
  RECEIVE_TASK = 'receiveTask',
  PARALLEL_GATEWAY = 'parallelGateway',
  SUB_PROCESS = 'subProcess',
}

export enum WorkflowTimerExecution {
  NEW = 1,
  SUCCESS = 2,
  RUNNING = 3,
  FAILED = 4,
}

export enum WorkflowVersionStatus {
  DRAFT = 1,
  PUBLISHED = 2,
  ARCHIVED = 3,
}
export enum WorkflowStatus {
  DRAFT = 1,
  ACTIVE = 2,
  INACTIVE = 3,
}

export enum WorkflowStepColor {
  //error states (red)
  FAILED_FILL = '#ffcdd2',
  FAILED_STROKE = '#c62828',

  //skipped states (grey)
  SKIPPED_FILL = '#e0e0e0',
  SKIPPED_STROKE = '#757575',

  //completed/approved states (green)
  COMPLETED_FILL = '#c8e6c9',
  COMPLETED_STROKE = '#205022',

  //current step (blue)
  CURRENT_FILL = '#bbdefb',
  CURRENT_STROKE = '#1976d2',
}

export enum WorkflowInstanceTokenStatus {
  ACTIVE = 1,
  MOVING = 2,
  WAITING = 3,
  COMPLETED = 4,
  FAILED = 5,
}

export enum WorkflowInstanceActivityStatus {
  COMPLETED = 1,
  FAILED = 2,
}

export const TokenToActivityStatus: Partial<
  Record<WorkflowInstanceTokenStatus, WorkflowInstanceActivityStatus>
> = {
  [WorkflowInstanceTokenStatus.MOVING]:
    WorkflowInstanceActivityStatus.COMPLETED,
  [WorkflowInstanceTokenStatus.COMPLETED]:
    WorkflowInstanceActivityStatus.COMPLETED,
  [WorkflowInstanceTokenStatus.WAITING]:
    WorkflowInstanceActivityStatus.COMPLETED,
  [WorkflowInstanceTokenStatus.FAILED]: WorkflowInstanceActivityStatus.FAILED,
};
//work request

export enum WorkRequestType {
  Task = 1,
  Approval,
  Signature,
}

export enum UserTaskGroupCode {
  Task = '76a1bc1f',
  Approval = '69831a7f',
  Signature = '021af98a',
}

export enum ResponsibleType {
  Department = 1,
  Position,
  User,
}

export enum IoType {
  INPUT = 1,
  OUTPUT = 2,
}

export enum MultiInstanceDecision {
  NextIteration = 'nextIteration',
  Done = 'done',
}

export enum GroupCode {
  Hook = '1b0a8e9c',
  Integration = 'c7d8e9f0',
}

export enum ActionCode {
  LINK_REF = '1b4g7d02',
}
