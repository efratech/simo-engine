export const actionsDescriptor = {
  name: 'Custom Task Actions',
  prefix: 'action',
  uri: 'http://customTaskActions',
  xml: {
    tagAlias: 'lowerCase',
  },
  associations: [],
  types: [
    {
      name: 'ActionsTask',
      extends: ['bpmn:Task'],
      properties: [
        {
          name: 'groupCode',
          isAttr: true,
          type: 'String',
        },
        {
          name: 'actionCode',
          isAttr: true,
          type: 'String',
        },
        {
          name: 'actionFields',
          isAttr: true,
          type: 'String',
        },
      ],
    },
  ],
};
export const conditionDescriptor = {
  name: 'Custom sequenceFlow',
  prefix: 'ConditionExpresion',
  uri: 'http://sequenceFlow',
  xml: {
    tagAlias: 'lowerCase',
  },
  associations: [],
  types: [
    {
      name: 'ConditionExpresion',
      extends: ['bpmn:SequenceFlow'],
      properties: [
        {
          name: 'condition',
          isAttr: true,
          type: 'String',
        },
      ],
    },
  ],
};

export const messageDescriptor = {
  name: 'CustomMessageStartEvent',
  prefix: 'message',
  uri: 'http://custom-message',
  xml: {
    tagAlias: 'lowerCase',
  },
  types: [
    {
      name: 'MessageStartEvent',
      extends: ['bpmn:StartEvent'],
      properties: [
        {
          name: 'messageCode',
          isAttr: true,
          type: 'String',
        },
        {
          name: 'messageDataStructure',
          isAttr: true,
          type: 'String',
        },
        {
          name: 'workflowRefCode',
          isAttr: true,
          type: 'String',
        },
      ],
    },
    {
      name: 'MessageDefinition',
      superClass: ['Element'],
      properties: [
        { name: 'id', isAttr: true, type: 'String' },
        { name: 'code', isAttr: true, type: 'String' },
        { name: 'dataStructure', type: 'String' },
        { name: 'workflowRefCode', isAttr: true, type: 'String' },
      ],
    },
    {
      name: 'MessageDefinitions',
      superClass: ['Element'],
      properties: [
        { name: 'messages', type: 'MessageDefinition', isMany: true },
      ],
    },
    {
      name: 'BpmnDefinitions',
      extends: ['bpmn:Definitions'],
      properties: [{ name: 'messageDefinitions', type: 'MessageDefinitions' }],
    },
  ],
};

export const signalDescriptor = {
  name: 'CustomSignalStartEvent',
  prefix: 'signal',
  uri: 'http://custom-signal',
  xml: {
    tagAlias: 'lowerCase',
  },
  types: [
    {
      name: 'SignalStartEvent',
      extends: ['bpmn:StartEvent'],
      properties: [
        {
          name: 'signalCode',
          isAttr: true,
          type: 'String',
        },
      ],
    },
  ],
};

export const parametersDescriptor = {
  name: 'Custom UserTask',
  prefix: 'taskParameters',
  uri: 'http://customUserTaskType',
  xml: {
    tagAlias: 'lowerCase',
  },
  types: [
    {
      name: 'ParameterTask',
      extends: ['bpmn:UserTask'],
      properties: [
        { name: 'type', isAttr: true, type: 'String' },
        { name: 'responsibleType', isAttr: true, type: 'String' },
        { name: 'responsibleUserId', isAttr: true, type: 'String' },
        { name: 'responsibleDepartmentId', isAttr: true, type: 'String' },
        { name: 'responsiblePositionId', isAttr: true, type: 'String' },
        { name: 'refCode', isAttr: true, type: 'String' },
        { name: 'refUuid', isAttr: true, type: 'String' },
        { name: 'defaultNotification', isAtr: true, type: 'Boolean' },
        { name: 'reference', isAttr: true, type: 'String' },
      ],
    },
  ],
};

export const errorHandlingDescriptor = {
  name: 'Custom Task Error Handling',
  prefix: 'error',
  uri: 'http://customTaskErrorHandling',
  xml: {
    tagAlias: 'lowerCase',
  },
  associations: [],
  types: [
    {
      name: 'ErrorHandlingTask',
      extends: ['bpmn:Task'],
      properties: [
        {
          name: 'onFailure',
          isAttr: true,
          type: 'String',
        },
      ],
    },
  ],
};

export const receiveTaskDescriptor = {
  name: 'Custom ReceiveTask',
  prefix: 'messageSubscription',
  uri: 'http://customMessageSubscription',
  xml: {
    tagAlias: 'lowerCase',
  },
  associations: [],
  types: [
    {
      name: 'SubscriptionTask',
      extends: ['bpmn:ReceiveTask'],
      properties: [
        {
          name: 'messageSubscriptionCode',
          isAttr: true,
          type: 'String',
        },
        {
          name: 'correlationKey',
          isAttr: true,
          type: 'String',
        },
      ],
    },
  ],
};

export const multiInstanceDescriptor = {
  name: 'Custom Loop',
  prefix: 'loop',
  uri: 'http://customLoop',
  xml: {
    tagAlias: 'lowerCase',
  },
  associations: [],
  types: [
    {
      name: 'LoopCharacteristics',
      superClass: ['Element'],
      properties: [
        { name: 'inputCollection', isAttr: true, type: 'String' },
        { name: 'inputElement', isAttr: true, type: 'String' },
        { name: 'outputCollection', isAttr: true, type: 'String' },
        { name: 'outputElement', isAttr: true, type: 'String' },
      ],
    },
  ],
};
