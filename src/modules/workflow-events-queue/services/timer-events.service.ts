import { Injectable, Logger } from '@nestjs/common';
import { forwardRef, Inject } from '@nestjs/common';
import { WorkflowEventQueue, WorkflowEventTimer } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowExecutionsService } from 'src/modules/workflow-executions/services/workflow-controller.service';
import { VersionsService } from 'src/modules/workflow-definitions/services/versions.service';
import { InstancesService } from 'src/modules/workflow-instances/services/instances.service';
import { InstanceStepsService } from 'src/modules/workflow-instances/services/instance-steps.service';
import {
  WorkflowEventType,
  WorkflowEventTimerType,
  WorkflowEventQueueStatus,
  WorkflowStatus,
  RefCode,
  WorkflowTimerExecution,
} from 'src/common/constants/workflow';
import { WorkflowEventData } from '../types/events-queue.types';
import { CronTime } from 'cron';
import cronParser from 'cron-parser';

@Injectable()
export class TimerEventsService {
  private readonly logger = new Logger(TimerEventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly executionService: WorkflowExecutionsService,
    private readonly instanceService: InstancesService,
    private readonly instanceStepService: InstanceStepsService,
    @Inject(forwardRef(() => VersionsService))
    private readonly versionService: VersionsService,
  ) {}

  async processTimerEvent(event: WorkflowEventQueue) {
    if (event.eventType === WorkflowEventType.TIMER) {
      try {
        const workflowId = (event.eventData as WorkflowEventData).workflowId;
        if (workflowId === undefined) {
          await this.prisma.workflowEventQueue.deleteMany({
            where: { id: event.id },
          });
          return;
        }

        const workflowVersion =
          await this.versionService.getVersionByWorkflowId(workflowId);

        if (
          workflowVersion?.workflow?.status === WorkflowStatus.INACTIVE ||
          workflowVersion?.workflow?.deletedAt !== null ||
          workflowVersion?.workflow?.deletedAt !== null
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

        await this.prisma.workflowEventQueue.update({
          where: { id: event.id },
          data: {
            status: WorkflowEventQueueStatus.PROCESSING,
          },
        });

        const workflowInstance = await this.instanceService.createInstance({
          workflowVersionId: workflowVersion.id,
          refCode: event.refCode,
          refUuid: event.refUuid,
          eventType: event.eventType,
          eventData: event.eventData,
        });

        await this.instanceStepService.createInstanceSteps({
          workflowInstanceId: workflowInstance.id,
          workflowVersionId: workflowVersion.id,
        });

        let payloadData: any = event.data === null ? undefined : event.data;

        await this.executionService.workflowController({
          workflowInstance,
          eventPayloadData: payloadData,
        });

        await this.prisma.workflowEventQueue.deleteMany({
          where: { id: event.id },
        });

        return { workflowInstanceId: workflowInstance.id };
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

  async processTimerEvents() {
    const now = new Date();

    const timerEvents = await this.prisma.workflowEventTimer.findMany({
      where: {
        active: true,
        executionStatus: {
          in: [
            WorkflowTimerExecution.SUCCESS,
            WorkflowTimerExecution.FAILED,
            WorkflowTimerExecution.NEW,
          ],
        },
        OR: [{ nextExecution: { lte: now } }, { nextExecution: null }],
      },
    });

    for (const timerEvent of timerEvents) {
      try {
        if (timerEvent.nextExecution && timerEvent.nextExecution > now) {
          continue;
        }

        const updated = await this.prisma.workflowEventTimer.updateMany({
          where: {
            id: timerEvent.id,
            executionStatus: {
              in: [
                WorkflowTimerExecution.SUCCESS,
                WorkflowTimerExecution.FAILED,
                WorkflowTimerExecution.NEW,
              ],
            },
            nextExecution: timerEvent.nextExecution,
          },
          data: { executionStatus: WorkflowTimerExecution.RUNNING },
        });

        if (updated.count === 0) {
          continue;
        }

        await this.addTimerInQueue(timerEvent);

        const tz = timerEvent.timeZone ?? 'Europe/Bucharest';
        const interval = cronParser.parse(timerEvent.value, {
          currentDate: now,
          tz,
        });

        const nextRun = interval.next().toDate();

        await this.prisma.workflowEventTimer.update({
          where: { id: timerEvent.id },
          data: {
            lastExecution: now,
            nextExecution: nextRun,
            executionStatus: WorkflowTimerExecution.SUCCESS,
          },
        });
      } catch (error: any) {
        this.logger.error(
          `Failed to process timer ${timerEvent.id}: ${error.message}`,
        );
        await this.prisma.workflowEventTimer.update({
          where: { id: timerEvent.id },
          data: {
            executionStatus: WorkflowTimerExecution.FAILED,
          },
        });
      }
    }
  }

  private async addTimerInQueue(timerEvent: WorkflowEventTimer) {
    try {
      const workflow = await this.prisma.workflow.findUnique({
        where: { id: timerEvent.workflowId },
      });

      if (workflow?.status === WorkflowStatus.INACTIVE) return;
      if (workflow?.deletedAt !== null) return;

      await this.prisma.workflowEventQueue.create({
        data: {
          eventType: WorkflowEventType.TIMER,
          eventData: {
            type: WorkflowEventTimerType.CYCLE,
            workflowId: timerEvent.workflowId,
            value: timerEvent.value,
          },
          status: WorkflowEventQueueStatus.NEW,
          refCode: RefCode.Workflow,
          refUuid: workflow?.uuid || '',
          data: {
            ...workflow,
          },
        },
      });
    } catch (error: any) {
      this.logger.error(
        `Failed to handle timer event ${timerEvent.id}: ${error.message}`,
      );
    }
  }

  async getAllTimers() {
    const timers = await this.prisma.workflowEventTimer.findMany({
      where: {
        workflow: {
          deletedAt: null,
        },
      },
      include: {
        workflow: true,
      },
    });

    return timers;
  }

  async getTimerById(timerId: number) {
    const timer = await this.prisma.workflowEventTimer.findUnique({
      where: { id: timerId },
      include: {
        workflow: true,
      },
    });

    return timer;
  }

  async getTimerByWorkflowId(workflowId: number) {
    const timer = await this.prisma.workflowEventTimer.findUnique({
      where: { id: workflowId },
    });
    return timer;
  }

  async createTimer(payload: {
    workflowId: number;
    timerData: Partial<WorkflowEventTimer>;
    active?: boolean;
  }) {
    const { workflowId, timerData, active } = payload;
    const { type, value } = timerData;

    if (type === undefined || value === undefined) {
      throw new Error('Timer type and value are required');
    }

    await this.validateCronExpression(value);

    const now = new Date();
    const tz = 'Europe/Bucharest';

    const interval = cronParser.parse(value, {
      currentDate: now,
      tz,
    });
    const nextRun = interval.next().toDate();
    const eventTimer = await this.prisma.workflowEventTimer.upsert({
      where: { workflowId: Number(timerData.workflowId) },
      update: {
        type,
        value,
        nextExecution: nextRun,
      },
      create: {
        workflowId,
        type,
        value,
        active: active ?? true,
        nextExecution: nextRun,
      },
    });

    return eventTimer;
  }

  async deleteTimer(workflowId: number) {
    const timerEvent = await this.prisma.workflowEventTimer.findUnique({
      where: { workflowId: Number(workflowId) },
    });

    await this.prisma.workflowEventTimer.delete({
      where: { workflowId: Number(workflowId) },
    });

    return timerEvent;
  }

  async updateTimer(params: {
    timerId: number;
    type: WorkflowEventTimerType;
    value: string;
    active: boolean;
  }) {
    const { timerId, type, value, active } = params;

    await this.validateCronExpression(value);

    const now = new Date();
    const tz = 'Europe/Bucharest';

    const interval = cronParser.parse(value, {
      currentDate: now,
      tz,
    });
    const nextRun = interval.next().toDate();

    const updatedTimer = await this.prisma.workflowEventTimer.update({
      where: { id: timerId },
      data: {
        type,
        value,
        active,
        nextExecution: nextRun,
      },
      include: {
        workflow: true,
      },
    });

    await this.prisma.workflow.update({
      where: { id: updatedTimer.workflowId },
      data: {
        status: updatedTimer.active
          ? WorkflowStatus.ACTIVE
          : WorkflowStatus.INACTIVE,
        updatedAt: new Date(),
      },
    });

    return updatedTimer;
  }

  private async validateCronExpression(expression: string): Promise<void> {
    try {
      new CronTime(expression);
    } catch (error: any) {
      throw new Error(
        `Invalid cron expression "${expression}": ${error.message}`,
      );
    }
  }
}
