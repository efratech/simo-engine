import { HttpException, HttpStatus } from '@nestjs/common';
import { XMLParser } from 'fast-xml-parser';
import { WorkflowEventType } from 'src/common/constants/workflow';
import { WorkflowsService } from 'src/modules/workflow-definitions/services/workflows.service';
import { v4 as uuidv4 } from 'uuid';

export async function compareXmls(
  xml1: string,
  xml2: string,
): Promise<boolean> {
  const parser = new XMLParser({
    ignoreDeclaration: true, // Ignore XML declaration
    ignoreAttributes: false, // Keep attributes
    attributeNamePrefix: '', // Don't prefix attributes
    trimValues: true, // Trim text values
    parseTagValue: true, // Parse numbers, booleans
    parseAttributeValue: true, // Parse attribute values
  });

  try {
    const obj1 = parser.parse(xml1);
    const obj2 = parser.parse(xml2);

    return JSON.stringify(obj1) === JSON.stringify(obj2);
  } catch (error: any) {
    throw new Error('Failed to parse XML');
  }
}

/**
 * Extract start event type from XML content
 */
export async function extractStartEventType(
  xmlContent: string,
): Promise<WorkflowEventType | null> {
  const startEventMatch = xmlContent.match(
    /<bpmn:startEvent[^>]*>([\s\S]*?)<\/bpmn:startEvent>/,
  );

  if (!startEventMatch) {
    return null;
  }

  const startEventContent = startEventMatch[1];

  if (startEventContent.includes('<bpmn:timerEventDefinition')) {
    return WorkflowEventType.TIMER;
  }
  if (startEventContent.includes('<bpmn:signalEventDefinition')) {
    return WorkflowEventType.SIGNAL;
  }
  if (startEventContent.includes('<bpmn:messageEventDefinition')) {
    return WorkflowEventType.MESSAGE;
  }
  return WorkflowEventType.MANUAL;
}

/**
 * Extract message code from XML content
 */
export async function extractMessageCode(
  xmlContent: string,
): Promise<string | null> {
  // Try to extract from message:messageCode attribute in startEvent
  const startEventMatch = xmlContent.match(
    /<bpmn:startEvent[^>]*message:messageCode="([^"]+)"[^>]*>/,
  );
  if (startEventMatch && startEventMatch[1]) {
    return startEventMatch[1];
  }

  // Try to extract from message:messageDefinition code attribute
  const messageDefMatch = xmlContent.match(
    /<message:messageDefinition[^>]*code="([^"]+)"[^>]*>/,
  );
  if (messageDefMatch && messageDefMatch[1]) {
    return messageDefMatch[1];
  }

  return null;
}

/**
 * Generate a unique message code
 */
export async function generateUniqueMessageCode(
  workflowService: WorkflowsService,
): Promise<string> {
  const MAX_ATTEMPTS = 3;
  let attempts = 0;

  while (attempts < MAX_ATTEMPTS) {
    attempts++;
    const code = uuidv4().split('-')[0];

    const existingWorkflow = await workflowService.getWorkflowByMessageCode({
      messageCode: code,
    });

    if (!existingWorkflow) {
      return code;
    }
  }

  throw new HttpException(
    'Failed to generate unique message code',
    HttpStatus.INTERNAL_SERVER_ERROR,
  );
}

/**
 * Replace all occurrences of message code in XML
 */
export async function replaceMessageCodeInXml(params: {
  xmlContent: string;
  oldCode: string;
  newCode: string;
}): Promise<string> {
  const { xmlContent, oldCode, newCode } = params;
  const escapedOldCode = oldCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let updatedXml = xmlContent;

  // Replace in message:messageDefinition code attribute
  updatedXml = updatedXml.replace(
    new RegExp(
      `(<message:messageDefinition[^>]*code=")${escapedOldCode}(")`,
      'g',
    ),
    `$1${newCode}$2`,
  );

  // Replace in bpmn:startEvent message:messageCode attribute
  updatedXml = updatedXml.replace(
    new RegExp(`(message:messageCode=")${escapedOldCode}(")`, 'g'),
    `$1${newCode}$2`,
  );

  // Replace in bpmn:message name attribute
  updatedXml = updatedXml.replace(
    new RegExp(`(<bpmn:message[^>]*name=")${escapedOldCode}(")`, 'g'),
    `$1${newCode}$2`,
  );

  return updatedXml;
}
