export interface Element {
  bpmnStepType: string;
  bpmnStepId: string;
  bpmnStepName?: string;
  bpmnStepDocumentation?: string;
  data: StepData;
}

export interface BPMNElement {
  $: {
    id: string;
    name?: string;
    [key: string]: string | undefined;
  };
  [key: string]: any;
}

export interface BPMNProcess {
  $: {
    id: string;
    name?: string;
  };
  'bpmn:sequenceFlow'?: BPMNSequenceFlow[];
  [key: string]: any;
}

export interface BPMNSequenceFlow {
  $: {
    id: string;
    sourceRef: string;
    targetRef: string;
  };
}

export interface ParsedElement {
  type: string;
  data: any;
}

export interface OutgoingFlow {
  id: string;
  condition?: string;
  default?: boolean;
}

export interface ModdleSequenceFlow {
  id: string;
  sourceRef?: { id: string };
  targetRef?: { id: string };
  condition?: string;
}

export interface ModdleEventDefinition {
  $type: string;
  [key: string]: any;
}

export interface MultiInstanceConfig {
  isSequential: boolean;
  inputCollection: string | any[];
  inputElement?: string;
  outputCollection?: string;
  outputElement?: string;
  completionCondition?: string;
}

export interface StepData {
  incoming: string[];
  outgoing: (string | OutgoingFlow)[];
  groupCode?: string;
  actionCode?: string;
  actionFields?: Record<string, any>;
  onFailure?: string;
  multiInstance?: MultiInstanceConfig;
  reference?: Record<string, any>;
  eventDefinitions?: ModdleEventDefinition[];
  messageDataStructure?: string;
  correlationKey?: string;
  messageSubscriptionCode?: string;
  subProcessId?: string;
  isSubProcess?: boolean;
  subProcessStartEventId?: string;
  [key: string]: any;
}
