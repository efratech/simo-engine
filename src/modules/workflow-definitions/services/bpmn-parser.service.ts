import { Injectable, Logger } from '@nestjs/common';
import { createBpmnModdle } from 'src/common/bpmn/bpmn-moddle';
import {
  BPMNElement,
  BPMNProcess,
  Element,
  ModdleEventDefinition,
  ModdleSequenceFlow,
  MultiInstanceConfig,
  OutgoingFlow,
  ParsedElement,
  StepData,
} from '../types/bpmn-parser.types';

interface ParseContext {
  elements: Element[];
  sequenceFlowsMap: Record<string, ModdleSequenceFlow>;
  elementsMap: Record<string, ParsedElement>;
  incomingFlowsMap: Record<string, string[]>;
  outgoingFlowsMap: Record<string, string[]>;
  subProcessOf: Record<string, string>;
  subProcessStartEventId: Record<string, string>;
  allSequenceFlows: ModdleSequenceFlow[];
  visited: Set<string>;
  endEvents: string[];
}

@Injectable()
export class BpmnParserService {
  private readonly logger = new Logger(BpmnParserService.name);

  private static readonly EXCLUDED_KEYS = [
    '$',
    'id',
    'name',
    'sourceRef',
    'targetRef',
    'incoming',
    'outgoing',
    'documentation',
    'signalCode',
    'messageCode',
    'workflowRefCode',
    'loopCharacteristics',
    'flowElements',
    'artifacts',
  ];

  async extractProcessElements(xmlContent: string): Promise<Element[]> {
    const ctx = this.createContext();

    const parsedData = await this.parseXml(xmlContent);

    if (!parsedData?.rootElements) return ctx.elements;

    const process: BPMNProcess = parsedData.rootElements.find(
      (el: BPMNElement) => el.$type === 'bpmn:Process',
    );

    if (!process) {
      throw new Error('No Process found.');
    }

    // Flatten the process + subprocess bodies, then derive connectivity.
    this.collectElements(ctx, process.flowElements);
    this.buildFlowMaps(ctx);

    const startEvents = this.findRootStartEvents(ctx);
    if (startEvents.length === 0) {
      this.logger.warn('No Start Event found.');
      return ctx.elements;
    }

    // Walk all non-(root-)end elements first.
    for (const startEvent of startEvents) {
      if (!ctx.visited.has(startEvent.data.id)) {
        this.walk(ctx, startEvent.data.id);
      }
    }

    // root end events sort last.
    this.pushDeferredEndEvents(ctx);

    return ctx.elements;
  }

  private async parseXml(xmlContent: string): Promise<any> {
    const moddle = createBpmnModdle();

    const { rootElement, warnings } = await moddle.fromXML(xmlContent);

    if (warnings?.length) {
      this.logger.warn(
        `BPMN parsed with ${warnings.length} warning(s): ${warnings
          .map((warning: any) => warning?.message ?? String(warning))
          .join('; ')}`,
      );
    }

    return rootElement;
  }

  private createContext(): ParseContext {
    return {
      elements: [],
      sequenceFlowsMap: {},
      elementsMap: {},
      incomingFlowsMap: {},
      outgoingFlowsMap: {},
      subProcessOf: {},
      subProcessStartEventId: {},
      allSequenceFlows: [],
      visited: new Set<string>(),
      endEvents: [],
    };
  }

  // Recursively flatten the process and any (embedded) subprocess
  private collectElements(
    ctx: ParseContext,
    flowElements: BPMNElement[],
    containerId?: string,
  ): void {
    if (!Array.isArray(flowElements)) return;

    for (const element of flowElements) {
      if (element.$type === 'bpmn:SequenceFlow') {
        ctx.allSequenceFlows.push(element as unknown as ModdleSequenceFlow);
        continue;
      }

      const type = element.$type
        .replace('bpmn:', '')
        .replace(/^[A-Z]/, (match: string) => match.toLowerCase());
      ctx.elementsMap[element.id] = { type, data: element };

      if (containerId) ctx.subProcessOf[element.id] = containerId;

      if (type === 'subProcess') {
        const innerElements: BPMNElement[] = element.flowElements || [];
        const innerStart = innerElements.find(
          (child: BPMNElement) => child.$type === 'bpmn:StartEvent',
        );
        if (innerStart) ctx.subProcessStartEventId[element.id] = innerStart.id;
        this.collectElements(ctx, innerElements, element.id);
      }
    }
  }

  // Populate the sequence-flow / incoming / outgoing maps
  private buildFlowMaps(ctx: ParseContext): void {
    ctx.allSequenceFlows.forEach((flow: ModdleSequenceFlow) => {
      ctx.sequenceFlowsMap[flow.id] = flow;
      const source = flow.sourceRef?.id;
      const target = flow.targetRef?.id;

      if (target) {
        if (!ctx.incomingFlowsMap[target]) ctx.incomingFlowsMap[target] = [];
        ctx.incomingFlowsMap[target].push(flow.id);
      }
      if (source) {
        if (!ctx.outgoingFlowsMap[source]) ctx.outgoingFlowsMap[source] = [];
        ctx.outgoingFlowsMap[source].push(flow.id);
      }
    });
  }

  private findRootStartEvents(ctx: ParseContext): ParsedElement[] {
    return Object.values(ctx.elementsMap).filter(
      (el) => el.type === 'startEvent' && !ctx.subProcessOf[el.data.id],
    );
  }

  private walk(ctx: ParseContext, elementId: string): void {
    if (ctx.visited.has(elementId)) return;

    const element = ctx.elementsMap[elementId];
    if (!element) return;

    // Defer ROOT end events until the end
    if (element.type === 'endEvent' && !ctx.subProcessOf[elementId]) {
      ctx.endEvents.push(elementId);
      return;
    }

    ctx.visited.add(elementId);

    const attributes = element.data;
    const documentation: string = attributes.documentation?.[0]?.text;
    const data = this.buildStepData(ctx, element);

    ctx.elements.push({
      bpmnStepType: element.type,
      bpmnStepId: attributes.id,
      ...(attributes.name ? { bpmnStepName: attributes.name } : {}),
      ...(documentation ? { bpmnStepDocumentation: documentation } : {}),
      data,
    });

    // Descend into the subprocess body via its inner start event
    if (
      element.type === 'subProcess' &&
      ctx.subProcessStartEventId[elementId]
    ) {
      this.walk(ctx, ctx.subProcessStartEventId[elementId]);
    }

    // Follow outgoing flows.
    data.outgoing.forEach((flow) => {
      const flowId = typeof flow === 'string' ? flow : flow.id;
      const sequenceFlow = ctx.sequenceFlowsMap[flowId];
      if (sequenceFlow) {
        const targetElementId = sequenceFlow.targetRef?.id;
        if (targetElementId && !ctx.visited.has(targetElementId)) {
          this.walk(ctx, targetElementId);
        }
      }
    });
  }

  private buildStepData(ctx: ParseContext, element: ParsedElement): StepData {
    const attributes = element.data;
    const elementId = attributes.id;
    const data: StepData = { incoming: [], outgoing: [] };

    Object.assign(data, this.extractAttributes(attributes));

    const eventDefinitions = this.extractEventDefinitions(attributes);
    if (eventDefinitions) data.eventDefinitions = eventDefinitions;

    data.incoming = ctx.incomingFlowsMap[elementId] || [];
    data.outgoing = this.extractOutgoing(ctx, element);

    const multiInstance = this.extractMultiInstance(attributes);
    if (multiInstance) data.multiInstance = multiInstance;

    // subprocess membership + container flags
    if (ctx.subProcessOf[elementId]) {
      data.subProcessId = ctx.subProcessOf[elementId];
    }
    if (element.type === 'subProcess') {
      data.isSubProcess = true;
      if (ctx.subProcessStartEventId[elementId]) {
        data.subProcessStartEventId = ctx.subProcessStartEventId[elementId];
      }
    }

    return data;
  }

  /**
   * Generic sweep of custom/extension attributes, skipping internal keys and
   * flow references. `actionFields`/`reference` are JSON-parsed when stringy.
   */
  private extractAttributes(
    attributes: Record<string, any>,
  ): Record<string, any> {
    const data: Record<string, any> = {};

    Object.entries(attributes).forEach(([attrKey, attrValue]) => {
      if (
        BpmnParserService.EXCLUDED_KEYS.some((excludedKey) =>
          attrKey.startsWith(excludedKey),
        )
      ) {
        return;
      }

      const cleanKey = attrKey.includes(':') ? attrKey.split(':')[1] : attrKey;

      if (
        (cleanKey === 'actionFields' || cleanKey === 'reference') &&
        typeof attrValue === 'string'
      ) {
        try {
          data[cleanKey] = JSON.parse(attrValue);
        } catch (e) {
          data[cleanKey] = attrValue;
        }
      } else {
        data[cleanKey] = attrValue;
      }
    });

    return data;
  }

  // Attach message/signal codes onto their matching event definitions
  private extractEventDefinitions(
    attributes: Record<string, any>,
  ): ModdleEventDefinition[] | undefined {
    if (!attributes.eventDefinitions) return undefined;

    return attributes.eventDefinitions.map((def: ModdleEventDefinition) => {
      if (def.$type === 'bpmn:SignalEventDefinition' && attributes.signalCode) {
        return { ...def, signalCode: attributes.signalCode };
      }
      if (
        def.$type === 'bpmn:MessageEventDefinition' &&
        attributes.messageCode
      ) {
        return {
          ...def,
          messageCode: attributes.messageCode,
          workflowRefCode: attributes.workflowRefCode,
        };
      }
      return def;
    });
  }

  /**
   * Outgoing flow ids for an element. Exclusive gateways carry each flow's
   * condition (and the default flag); everything else is a plain id list.
   */
  private extractOutgoing(
    ctx: ParseContext,
    element: ParsedElement,
  ): (string | OutgoingFlow)[] {
    const elementId = element.data.id;
    const outgoing = ctx.outgoingFlowsMap[elementId] || [];

    if (element.type !== 'exclusiveGateway') {
      return outgoing;
    }

    const defaultFlowId = element.data.default?.id;

    return outgoing.map((flowId: string) => {
      const sequenceFlow = ctx.sequenceFlowsMap[flowId];
      const condition = sequenceFlow?.condition;

      const flow: OutgoingFlow = { id: flowId };
      if (condition) flow.condition = condition;
      if (flowId === defaultFlowId) flow.default = true;
      return flow;
    });
  }

  // Multi-instance (loop) config, read from loopCharacteristics
  private extractMultiInstance(
    attributes: Record<string, any>,
  ): MultiInstanceConfig | undefined {
    const loopConfig = attributes.loopCharacteristics;
    if (loopConfig?.$type !== 'bpmn:MultiInstanceLoopCharacteristics') {
      return undefined;
    }

    const ext = (loopConfig.extensionElements?.values ?? []).find(
      (value: any) => value.$type === 'loop:LoopCharacteristics',
    );

    return {
      isSequential: loopConfig.isSequential,
      inputCollection: this.parseLiteralCollection(ext?.inputCollection),
      inputElement: ext?.inputElement,
      outputCollection: ext?.outputCollection,
      outputElement: ext?.outputElement,
      completionCondition: loopConfig.completionCondition?.body,
    };
  }

  private parseLiteralCollection(raw?: string): string | any[] {
    // the modeler requires the field, so a missing one means hand-authored XML
    if (typeof raw !== 'string') return '';

    const trimmed = raw.trim();
    if (!trimmed.startsWith('[')) return raw;

    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : raw;
    } catch {
      return raw;
    }
  }

  // Append the deferred root end events
  private pushDeferredEndEvents(ctx: ParseContext): void {
    ctx.endEvents.forEach((endEventId) => {
      if (ctx.visited.has(endEventId)) return;

      const element = ctx.elementsMap[endEventId];
      if (!element) return;

      ctx.visited.add(endEventId);
      const attributes = element.data;
      const data: StepData = { incoming: [], outgoing: [] };

      data.incoming = ctx.incomingFlowsMap[endEventId] || [];
      data.outgoing = [];

      if (ctx.subProcessOf[endEventId]) {
        data.subProcessId = ctx.subProcessOf[endEventId];
      }

      ctx.elements.push({
        bpmnStepType: 'endEvent',
        bpmnStepId: attributes.id,
        ...(attributes.name ? { bpmnStepName: attributes.name } : {}),
        data,
      });
    });
  }
}
