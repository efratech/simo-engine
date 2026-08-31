import * as BpmnModdle from 'bpmn-moddle';
import {
  actionsDescriptor,
  conditionDescriptor,
  parametersDescriptor,
  signalDescriptor,
  messageDescriptor,
  errorHandlingDescriptor,
  receiveTaskDescriptor,
  multiInstanceDescriptor,
} from '../bpmn/bpmn-moddle-descriptors';

/**
 * Single registry of the custom moddle descriptors used across the engine.
 * Add new namespaces here (e.g. `loop`) and every parse/serialize path that
 * uses {@link createBpmnModdle} picks them up automatically.
 */
const descriptors = {
  parameters: parametersDescriptor,
  actions: actionsDescriptor,
  condition: conditionDescriptor,
  signal: signalDescriptor,
  message: messageDescriptor,
  error: errorHandlingDescriptor,
  receiveTask: receiveTaskDescriptor,
  multiInstance: multiInstanceDescriptor,
};
let moddle: any;
/** Create a bpmn-moddle instance with all engine descriptors registered. */
export function createBpmnModdle(): any {
  if (!moddle) moddle = new BpmnModdle(descriptors);
  return moddle;
}
