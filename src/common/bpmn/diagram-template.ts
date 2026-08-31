import { v4 as uuidv4 } from 'uuid';

export const defaultDiagramxml = `<bpmn:definitions xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" id="Definitions_empty" targetNamespace="http://bpmn.io/schema/bpmn">
<bpmn:process id="Process_empty" isExecutable="true">
<bpmn:startEvent id="Event_034s66a"/>
</bpmn:process>
<bpmndi:BPMNDiagram id="BPMNDiagram_empty">
<bpmndi:BPMNPlane id="BPMNPlane_empty" bpmnElement="Process_empty">
<bpmndi:BPMNShape id="Event_034s66a_di" bpmnElement="Event_034s66a">
<dc:Bounds x="222" y="232" width="36" height="36"/>
</bpmndi:BPMNShape>
</bpmndi:BPMNPlane>
</bpmndi:BPMNDiagram>
</bpmn:definitions>`;

export const getMessageStartEventTemplate = ({
  workflowRef,
}: {
  workflowRef: string;
}) => {
  const timestamp = Date.now();
  const messageId = `Message_${timestamp}`;
  const messageCode = uuidv4().split('-')[0];

  const bpmnMessageTemplate = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" 
                  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" 
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" 
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" 
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI" 
                  xmlns:message="http://custom-message" 
                  id="Definitions_empty" 
                  targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:extensionElements>
    <message:messageDefinitions>
      <message:messageDefinition id="${messageId}" code="${messageCode}">
        <message:dataStructure>{}</message:dataStructure>
      </message:messageDefinition>
    </message:messageDefinitions>
  </bpmn:extensionElements>
  <bpmn:process id="Process_empty" isExecutable="true">
    <bpmn:sequenceFlow id="Flow_0tdtzsk" sourceRef="Event_034s66a" targetRef="Event_1gw49dh" />
    <bpmn:endEvent id="Event_1gw49dh">
      <bpmn:incoming>Flow_0tdtzsk</bpmn:incoming>
    </bpmn:endEvent>
    <bpmn:startEvent id="Event_034s66a" 
                     message:messageCode="${messageCode}" 
                     message:messageDataStructure="{}" 
                     message:workflowRefCode="${workflowRef}">
      <bpmn:outgoing>Flow_0tdtzsk</bpmn:outgoing>
      <bpmn:messageEventDefinition id="MessageEventDefinition_0ejrzvq" messageRef="${messageId}" />
    </bpmn:startEvent>
  </bpmn:process>
  <bpmn:message id="${messageId}" name="${messageCode}" />
  <bpmndi:BPMNDiagram id="BPMNDiagram_empty">
    <bpmndi:BPMNPlane id="BPMNPlane_empty" bpmnElement="Process_empty">
      <bpmndi:BPMNShape id="Event_1gw49dh_di" bpmnElement="Event_1gw49dh">
        <dc:Bounds x="502" y="242" width="36" height="36" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Event_0pe7bo1_di" bpmnElement="Event_034s66a">
        <dc:Bounds x="202" y="242" width="36" height="36" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_0tdtzsk_di" bpmnElement="Flow_0tdtzsk">
        <di:waypoint x="238" y="260" />
        <di:waypoint x="502" y="260" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

  return bpmnMessageTemplate;
};
