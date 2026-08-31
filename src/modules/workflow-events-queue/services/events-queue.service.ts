import { Injectable, Logger } from '@nestjs/common';
import { WorkflowEventQueue } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  WorkflowEventType,
  WorkflowSettingsCodes,
} from 'src/common/constants/workflow';
import { callMainApp } from 'src/common/helpers/callMainApp';
import { ManualEventsService } from './manual-events.service';
import { MessageEventsService } from './message-events.service';
import { ReceiveTaskEventsService } from './receive-task-events.service';
import { SignalEventsService } from './signal-events.service';
import { TimerEventsService } from './timer-events.service';
import { UserTaskEventsService } from './user-task-events.service';

@Injectable()
export class EventsQueueService {
  private readonly logger = new Logger(EventsQueueService.name);

  constructor(
    public readonly prisma: PrismaService,
    private readonly manualEventService: ManualEventsService,
    public readonly messageEventService: MessageEventsService,
    private readonly receiveTaskEventService: ReceiveTaskEventsService,
    private readonly signalEventService: SignalEventsService,
    public readonly timerEventService: TimerEventsService,
    private readonly userTaskEventService: UserTaskEventsService,
  ) {}

  async processEvent(event: WorkflowEventQueue) {
    this.manualEventService.processManualEvent(event);
    this.signalEventService.processSignalEvent(event);
    this.timerEventService.processTimerEvent(event);
    this.messageEventService.processMessageEvent(event);
    this.receiveTaskEventService.processReceiveTaskEvent(event);
    this.userTaskEventService.processUserTaskEvent(event);
  }

  async processQueue(processEvent: (event: WorkflowEventQueue) => void) {
    const queueEvents = await this.prisma.workflowEventQueue.findMany({});
    if (queueEvents.length === 0) return;

    const queueRunningStatus = await this.prisma.workflowSettings.findUnique({
      where: { code: WorkflowSettingsCodes.WORKFLOW_QUEUE_STATUS },
    });

    if (queueRunningStatus?.value !== 'running') return;

    for (const event of queueEvents) {
      processEvent(event);
    }
  }

  async getAllQueueEvents() {
    const queueEvents = await this.prisma.workflowEventQueue.findMany({
      include: {
        workflowRef: {
          include: {
            workflowGroup: true,
          },
        },
      },
    });

    return queueEvents;
  }

  async getQueueEventById(eventId: number) {
    const queueEvent = await this.prisma.workflowEventQueue.findUnique({
      where: { id: eventId },
      include: {
        workflowRef: {
          include: {
            workflowGroup: true,
          },
        },
      },
    });

    return queueEvent;
  }

  async createQueueEvent(payload: WorkflowEventQueue) {
    if (payload.eventType === WorkflowEventType.MESSAGE) {
      const messageCode = (payload.eventData as { code: string }).code;
      const workflowMessage = await this.prisma.workflowEventMessage.findUnique(
        {
          where: { code: messageCode },
        },
      );

      if (workflowMessage?.active === false)
        return { success: true, message: 'Message is inactive' };
    }

    if (payload.eventType === WorkflowEventType.SIGNAL) {
      const signalCode = (payload.eventData as { code: string }).code;
      const workflowSignal = await this.prisma.workflowEventSignal.findUnique({
        where: { code: signalCode },
      });

      if (workflowSignal?.active === false)
        return { success: true, message: 'Signal is inactive' };
    }

    const event = await this.prisma.workflowEventQueue.create({
      data: {
        ...payload,
        data: payload.data as any,
        eventData: payload.eventData as any,
      },
    });
    return event;
  }

  async deleteQueueEvent(eventId: number) {
    const deletedEvent = await this.prisma.workflowEventQueue.delete({
      where: { id: eventId },
    });
    return deletedEvent;
  }

  async processQueueFallback() {
    const response = await callMainApp({
      url: `/simo/api/eventsQueue/fallback`,
      method: 'GET',
    });

    if (!response.ok) {
      throw new Error(`Failed to process queue fallback: ${response.error}`);
    }

    const fallbackEvents = response.data || [];

    if (fallbackEvents.length === 0) return;

    const errors: { eventId: number; error: string }[] = [];

    for (const event of fallbackEvents) {
      try {
        if (event.eventType === WorkflowEventType.MESSAGE) {
          const messageCode = (event.eventData as { code: string }).code;
          const workflowMessage =
            await this.prisma.workflowEventMessage.findUnique({
              where: { code: messageCode },
            });

          if (workflowMessage?.active === false) {
            await this.deleteQueueFallbackEvent(
              event.id,
              'Queue fallback event deleted. Reason: message is inactive',
            );
            continue;
          }
        }

        if (event.eventType === WorkflowEventType.SIGNAL) {
          const signalCode = (event.eventData as { code: string }).code;
          const workflowSignal =
            await this.prisma.workflowEventSignal.findUnique({
              where: { code: signalCode },
            });

          if (workflowSignal?.active === false) {
            await this.deleteQueueFallbackEvent(
              event.id,
              'Queue fallback event deleted. Reason: signal is inactive',
            );
            continue;
          }
        }

        await this.prisma.$transaction(async (tx) => {
          await tx.workflowEventQueue.create({
            data: {
              refCode: event.refCode,
              refUuid: event.refUuid,
              eventType: event.eventType,
              status: event.status,
              data: event.data ? JSON.parse(JSON.stringify(event.data)) : {},
              eventData: event.eventData
                ? JSON.parse(JSON.stringify(event.eventData))
                : {},
            },
          });

          await this.deleteQueueFallbackEvent(
            event.id,
            'Event processed successfully',
          );
        });
      } catch (error: any) {
        this.logger.error(
          `Failed to process fallback event ${event.id}: ${error.message}`,
        );
        errors.push({ eventId: event.id, error: error.message });
      }
    }

    return {
      success: errors.length === 0,
      message:
        errors.length === 0
          ? 'All queue fallback events processed successfully'
          : `Processed queue fallback with ${errors.length} error(s)`,
      errors,
    };
  }

  private async deleteQueueFallbackEvent(eventId: number, message: string) {
    const response = await callMainApp({
      url: `/simo/api/eventsQueue/fallback/${eventId}`,
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(
        `Failed to delete fallback event ${eventId}: ${response.error}`,
      );
    }

    return {
      success: true,
      message: message || 'Event deleted successfully',
    };
  }
}
