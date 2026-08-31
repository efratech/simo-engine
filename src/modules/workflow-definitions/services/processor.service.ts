import {
  BadRequestException,
  forwardRef,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import * as BpmnModdle from 'bpmn-moddle';
import { PrismaService } from 'src/prisma/prisma.service';
import { VersionsService } from 'src/modules/workflow-definitions/services/versions.service';
import { FilesService } from 'src/modules/workflow-definitions/services/files.service';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';
import {
  actionsDescriptor,
  conditionDescriptor,
  messageDescriptor,
  parametersDescriptor,
  signalDescriptor,
  errorHandlingDescriptor,
  receiveTaskDescriptor,
} from 'src/common/bpmn/bpmn-moddle-descriptors';
import {
  WorkflowEventTimerType,
  WorkflowEventType,
  WorkflowStatus,
  WorkflowVersionStatus,
} from 'src/common/constants/workflow';
import { WorkflowsService } from './workflows.service';
import { compareXmls } from 'src/common/bpmn/xml-utils';
import axios from 'axios';
import { TimerEventsService } from 'src/modules/workflow-events-queue/services/timer-events.service';
import { MessageEventsService } from 'src/modules/workflow-events-queue/services/message-events.service';
import { JWT_KID } from 'src/common/types/jwt-guard.types';

@Injectable()
export class ProcessorService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WorkflowsService))
    private readonly workflowService: WorkflowsService,
    @Inject(forwardRef(() => VersionsService))
    private readonly versionService: VersionsService,
    private readonly fileService: FilesService,
    private readonly apiJwt: ApiJwtService,
    @Inject(forwardRef(() => TimerEventsService))
    private readonly timerEventService: TimerEventsService,
    @Inject(forwardRef(() => MessageEventsService))
    private readonly messageEventService: MessageEventsService,
  ) {}

  async processStartEventType(params: {
    workflowId: number;
    workflowSteps: any[];
  }) {
    let startEventType: number | undefined = undefined;

    const workflow = await this.prisma.workflow.findUnique({
      where: { id: params.workflowId },
      include: {
        workflowEventTimer: true,
        workflowVersion: {
          where: {
            publishStatus: WorkflowVersionStatus.PUBLISHED,
          },
        },
      },
    });

    // Only ROOT start events count — a subprocess body has its own start event
    // (tagged with data.subProcessId) which is not the instance start.
    const startEvents = params.workflowSteps.filter(
      (step) => step.bpmnStepType === 'startEvent' && !step.data?.subProcessId,
    );

    if (startEvents.length > 1) {
      throw new BadRequestException('Only one start event is allowed.');
    }

    const startEvent = startEvents[0];
    const startEventData = startEvent?.data || {};
    const eventDefinitions = startEventData.eventDefinitions || [];

    const timerEventDefinition = eventDefinitions.find(
      (def: any) => def?.$type === 'bpmn:TimerEventDefinition',
    );

    const signalEventDefinition = eventDefinitions.find(
      (def: any) => def?.$type === 'bpmn:SignalEventDefinition',
    );

    const messageEventDefinition = eventDefinitions.find(
      (def: any) => def?.$type === 'bpmn:MessageEventDefinition',
    );

    const messageDataStructure = startEventData.messageDataStructure || null;

    if (!timerEventDefinition && !signalEventDefinition)
      startEventType = WorkflowEventType.MANUAL;

    if (timerEventDefinition) startEventType = WorkflowEventType.TIMER;
    if (signalEventDefinition) startEventType = WorkflowEventType.SIGNAL;
    if (messageEventDefinition) startEventType = WorkflowEventType.MESSAGE;

    if (
      workflow &&
      workflow.workflowVersion.length > 0 &&
      startEventType !== undefined &&
      workflow.startEventType !== startEventType
    ) {
      throw new BadRequestException(
        'Cannot change start event type when workflow has a published version',
      );
    }

    if (timerEventDefinition) {
      if (timerEventDefinition.timeCycle) {
        await this.timerEventService.createTimer({
          workflowId: workflow!.id,
          timerData: {
            type: WorkflowEventTimerType.CYCLE,
            value: timerEventDefinition.timeCycle.body,
            workflowId: workflow!.id,
          },
          active: workflow?.status === WorkflowStatus.ACTIVE ? true : false,
        });
      } else {
        throw new BadRequestException(
          'Only cycle type is supported for workflow timer start event',
        );
      }
    }

    if (!timerEventDefinition) {
      const existingTimer = workflow?.workflowEventTimer?.find(
        (timer) => timer.workflowId === workflow.id,
      );

      if (existingTimer) {
        await this.timerEventService.deleteTimer(workflow!.id);
      }
    }

    if (messageEventDefinition) {
      await this.messageEventService.createMessage({
        code: messageEventDefinition.messageCode,
        workflowId: workflow!.id,
        workflowRefCode: messageEventDefinition.workflowRefCode,
        dataStructure: messageDataStructure,
        active: workflow?.status === WorkflowStatus.ACTIVE ? true : false,
      });
    }

    if (!messageEventDefinition) {
      const existingMessage = await this.prisma.workflowEventMessage.findFirst({
        where: { workflowId: workflow!.id },
      });

      if (existingMessage) {
        await this.messageEventService.deleteMessage(existingMessage.id);
      }
    }

    if (startEventType) {
      await this.prisma.workflow.update({
        where: { id: params.workflowId },
        data: { startEventType },
      });
    }
  }

  async duplicateWorkflow(workflowId: number, userId?: number) {
    const existingWorkflow = await this.prisma.workflow.findUnique({
      where: { id: workflowId },
      include: {
        workflowVersion: {
          include: {
            workflowVersionStep: true,
          },
          orderBy: {
            version: 'desc',
          },
          take: 1,
        },
        workflowEventTimer: true,
      },
    });

    if (!existingWorkflow) {
      throw new Error(`Workflow with ID ${workflowId} not found.`);
    }

    const latestVersion = existingWorkflow.workflowVersion[0];

    if (!latestVersion || !latestVersion.workflowFileId) {
      throw new HttpException(
        'Workflow has no published version with a file to duplicate',
        HttpStatus.BAD_REQUEST,
      );
    }

    const existingXmlContent = await this.fileService.getFileById(
      latestVersion.workflowFileId,
    );
    let workflowFileContent = existingXmlContent?.content;

    const duplicatedWorkflow = await this.prisma.workflow.create({
      data: {
        name: `${existingWorkflow.name} (Copy)`,
        description: existingWorkflow.description,
        startEventType: existingWorkflow.startEventType,
        createdByUserId: userId || 1,
        status: WorkflowStatus.DRAFT,
        displayInstances: existingWorkflow.displayInstances,
        deleteOldInstances: existingWorkflow.deleteOldInstances,
        maxNoOfInstances: existingWorkflow.maxNoOfInstances,
      },
    });

    if (duplicatedWorkflow.startEventType === WorkflowEventType.MESSAGE) {
      const newCode = await this.messageEventService.generateMessageCode();
      const newMessageId = 'Message_' + Date.now();

      workflowFileContent = workflowFileContent
        .toString()
        .replace(
          /<message:messageDefinition id="([^"]+)" code="([^"]+)">/,
          `<message:messageDefinition id="${newMessageId}" code="${newCode}">`,
        );

      workflowFileContent = workflowFileContent.replace(
        /<bpmn:startEvent[^>]+message:messageCode="([^"]+)"[^>]*>/,
        (match: string): string =>
          match.replace(
            /message:messageCode="[^"]+"/,
            `message:messageCode="${newCode}"`,
          ),
      );

      workflowFileContent = workflowFileContent.replace(
        /<bpmn:messageEventDefinition[^>]+messageRef="([^"]+)"[^>]*\/>/,
        `<bpmn:messageEventDefinition messageRef="${newMessageId}"/>`,
      );
    }

    const newWorkflowFile = await this.fileService.createFile({
      name: `${existingXmlContent?.name} (Copy)`,
      content: workflowFileContent || '',
    });

    await this.prisma.workflowVersion.create({
      data: {
        workflowId: duplicatedWorkflow.id,
        version: 1,
        publishStatus: WorkflowVersionStatus.DRAFT,
        workflowFileId: newWorkflowFile.id,
      },
    });

    return { existingWorkflow, duplicatedWorkflow };
  }

  // async syncDefaultWorkflows(
  //   defaultWorkflows: {
  //     xmlContent: string;
  //     code: string;
  //     workflowName: string;
  //     displayInstances?: boolean;
  //     deleteOldInstances?: boolean;
  //     maxNoOfInstances?: number;
  //   }[],
  // ) {
  //   //@ts-ignore
  //   const moddle = new BpmnModdle({
  //     parametersDescriptor,
  //     actionsDescriptor,
  //     conditionDescriptor,
  //     signal: signalDescriptor,
  //     message: messageDescriptor,
  //     error: errorHandlingDescriptor,
  //     receiveTask: receiveTaskDescriptor,
  //   });

  //   for (const defaultWorkflow of defaultWorkflows) {
  //     //@ts-ignore
  //     const { rootElement } = await moddle.fromXML(defaultWorkflow.xmlContent);

  //     const extractedElements = await this.extractProcessElements(rootElement);
  //     const existingWorkflow = await this.workflowService.getWorkflowByCode(
  //       defaultWorkflow.code,
  //     );

  //     if (existingWorkflow) {
  //       await this.workflowService.updateWorkflow({
  //         workflowId: existingWorkflow.id,
  //         data: {
  //           name: defaultWorkflow.workflowName,
  //           displayInstances: defaultWorkflow.displayInstances,
  //           deleteOldInstances: defaultWorkflow.deleteOldInstances,
  //           maxNoOfInstances: defaultWorkflow.maxNoOfInstances,
  //           createdByUserId: 1,
  //         },
  //       });

  //       const latestVersion = await this.versionService.getLatestVersion(
  //         existingWorkflow.id,
  //       );

  //       if (!latestVersion) {
  //         throw new HttpException(
  //           'Action default-workflow:No workflow version found',
  //           HttpStatus.NOT_FOUND,
  //         );
  //       }

  //       if (!latestVersion.workflowFileId) {
  //         throw new HttpException(
  //           'Action default-workflow:No workflow file found',
  //           HttpStatus.NOT_FOUND,
  //         );
  //       }

  //       const existingXmlContent = await this.fileService.getFileById(
  //         latestVersion.workflowFileId,
  //       );

  //       const xmlsAreEqual = await compareXmls(
  //         defaultWorkflow.xmlContent,
  //         existingXmlContent.content,
  //       );

  //       if (xmlsAreEqual === false) {
  //         await this.versionService.createNewPublishedVersion({
  //           workflowId: existingWorkflow.id,
  //           extractedElements: extractedElements,
  //           xml: defaultWorkflow.xmlContent,
  //         });

  //         return { message: 'New workflow version created' };
  //       }
  //     } else {
  //       const workflow = await this.workflowService.createWorkflow({
  //         name: defaultWorkflow.workflowName,
  //         code: defaultWorkflow.code,
  //         default: true,
  //         displayInstances: defaultWorkflow.displayInstances,
  //         status: WorkflowStatus.ACTIVE,
  //         createdByUserId: 1,
  //       });

  //       await this.versionService.publishExistingVersion({
  //         //@ts-ignore
  //         workflowId: workflow.newWorkflow.id,
  //         extractedElements: extractedElements,
  //         xml: defaultWorkflow.xmlContent,
  //       });

  //       return { message: 'New workflow created' };
  //     }
  //   }
  // }
}
