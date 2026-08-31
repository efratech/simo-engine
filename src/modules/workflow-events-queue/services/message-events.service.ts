import {
  forwardRef,
  Inject,
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { WorkflowEventQueue } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowExecutionsService } from 'src/modules/workflow-executions/services/workflow-controller.service';
import { VersionsService } from 'src/modules/workflow-definitions/services/versions.service';
import { InstancesService } from 'src/modules/workflow-instances/services/instances.service';
import { InstanceStepsService } from 'src/modules/workflow-instances/services/instance-steps.service';
import {
  WorkflowEventQueueStatus,
  WorkflowEventType,
  WorkflowStatus,
} from 'src/common/constants/workflow';
import { WorkflowEventData } from '../types/events-queue.types';
import { UpdateMessage } from '../types/message-events.types';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class MessageEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly executionService: WorkflowExecutionsService,
    private readonly instanceService: InstancesService,
    private readonly instanceStepService: InstanceStepsService,
    @Inject(forwardRef(() => VersionsService))
    private readonly versionService: VersionsService,
  ) {}

  async processMessageEvent(event: WorkflowEventQueue) {
    if (event.eventType === WorkflowEventType.MESSAGE) {
      try {
        const code = (event.eventData as { code?: string }).code;

        const messageEvent = await this.prisma.workflowEventMessage.findUnique({
          where: {
            code,
          },
        });

        if (!messageEvent) {
          await this.prisma.workflowEventQueue.deleteMany({
            where: { id: event.id },
          });
          return;
        }

        if (messageEvent.active === false) {
          await this.prisma.workflowEventQueue.deleteMany({
            where: { id: event.id },
          });
          return;
        }

        await this.prisma.workflowEventQueue.updateMany({
          where: { id: event.id },
          data: {
            status: WorkflowEventQueueStatus.PROCESSING,
          },
        });

        const workflowVersion =
          await this.versionService.getVersionByWorkflowId(
            messageEvent.workflowId,
          );

        if (
          !workflowVersion ||
          workflowVersion.workflow?.status === WorkflowStatus.INACTIVE ||
          workflowVersion.workflow?.deletedAt !== null
        ) {
          await this.prisma.workflowEventQueue.deleteMany({
            where: { id: event.id },
          });
          return;
        }

        //no instance can be created from this version
        if (
          !(await this.versionService.isVersionRunnable(workflowVersion.id))
        ) {
          await this.prisma.workflowEventQueue.deleteMany({
            where: { id: event.id },
          });
          return;
        }

        const workflowInstance = await this.instanceService.createInstance({
          workflowVersionId: workflowVersion.id,
          refCode: event.refCode,
          refUuid: event.refUuid,
          eventType: event.eventType,
          eventData: event.eventData as WorkflowEventData,
        });

        await this.instanceStepService.createInstanceSteps({
          workflowInstanceId: workflowInstance.id,
          workflowVersionId: workflowVersion.id,
        });

        const payloadData: any = event.data === null ? undefined : event.data;

        await this.executionService.workflowController({
          workflowInstance,
          eventPayloadData: payloadData,
        });

        await this.prisma.workflowEventQueue.deleteMany({
          where: { id: event.id },
        });

        return {
          succes: true,
          message: 'Message event processed successfully',
        };
      } catch (error: any) {
        await this.prisma.workflowEventQueue.updateMany({
          where: { id: event.id },
          data: {
            status: WorkflowEventQueueStatus.ERROR,
          },
        });
      }
    }
  }

  async getAllMessages() {
    const workflowsWithMessage =
      await this.prisma.workflowEventMessage.findMany({
        where: {
          workflow: {
            deletedAt: null,
          },
        },
        include: {
          workflow: true,
        },
      });

    return workflowsWithMessage;
  }

  async getMessageById(messageId: number) {
    const workflowWithMessage =
      await this.prisma.workflowEventMessage.findUnique({
        where: {
          id: Number(messageId),
        },
        include: {
          workflow: true,
        },
      });

    return workflowWithMessage;
  }

  async getMessageByCode(code: string) {
    const message = await this.prisma.workflowEventMessage.findUnique({
      where: {
        code,
      },
      include: {
        workflow: true,
      },
    });

    if (
      !message ||
      message.workflow.status === WorkflowStatus.INACTIVE ||
      message.workflow.deletedAt !== null
    ) {
      return null;
    }

    return message;
  }

  async getMessagesByCodes(codes: string[]) {
    const messages = await this.prisma.workflowEventMessage.findMany({
      where: { code: { in: codes } },
      include: { workflow: true },
    });

    const byCode = new Map(messages.map((m) => [m.code, m]));

    return Object.fromEntries(
      codes.map((code) => {
        const m = byCode.get(code);
        if (
          !m ||
          m.workflow.status === WorkflowStatus.INACTIVE ||
          m.workflow.deletedAt !== null
        ) {
          return [code, null];
        }
        return [code, m];
      }),
    );
  }

  async createMessage(params: {
    code: string;
    workflowId: number;
    workflowRefCode?: string;
    dataStructure?: any;
    active?: boolean;
  }) {
    const { code, workflowId, dataStructure, active, workflowRefCode } = params;

    let validatedDataStructure = {};
    if (dataStructure) {
      try {
        if (typeof dataStructure === 'object') {
          validatedDataStructure = JSON.parse(JSON.stringify(dataStructure));
        } else if (typeof dataStructure === 'string') {
          validatedDataStructure = JSON.parse(dataStructure);
        }
      } catch (error: any) {
        throw new Error(`Invalid message data structure: ${error.message}`);
      }
    }
    const message = await this.prisma.workflowEventMessage.upsert({
      where: { code },
      create: {
        code,
        dataStructure: validatedDataStructure ? validatedDataStructure : {},
        workflowId,
        active: active ?? true,
        workflowRefCode: workflowRefCode ?? null,
      },
      update: {
        dataStructure: validatedDataStructure ? validatedDataStructure : {},
        workflowRefCode: workflowRefCode ?? null,
      },
    });

    return message;
  }

  async updateMessage(messageId: number, updateMessageDto: UpdateMessage) {
    const data = updateMessageDto;

    const updatedMessage = await this.prisma.workflowEventMessage.update({
      where: { id: messageId },
      data: {
        ...data,
        updatedAt: new Date(),
      },
      include: {
        workflow: true,
      },
    });

    if (data.active === false) {
      await this.prisma.workflow.update({
        where: { id: updatedMessage.workflowId },
        data: {
          status: WorkflowStatus.INACTIVE,
        },
      });
    }

    if (data.active === true) {
      await this.prisma.workflow.update({
        where: { id: updatedMessage.workflowId },
        data: {
          status: WorkflowStatus.ACTIVE,
        },
      });
    }

    return updatedMessage;
  }

  async deleteMessage(messageId: number) {
    const deletedMessage = await this.prisma.workflowEventMessage.delete({
      where: { id: messageId },
    });

    return { succes: true, deleteType: 'permanent' };
  }

  async generateMessageCode() {
    const MAX_ATTEMPTS = 3;
    let attempts = 0;

    while (attempts < MAX_ATTEMPTS) {
      attempts++;
      const code = uuidv4().split('-')[0];

      const message = await this.prisma.workflowEventMessage.findUnique({
        where: {
          code,
        },
      });

      if (!message) {
        return { code };
      }
    }

    return new BadRequestException('Failed to generate message code');
  }
}
