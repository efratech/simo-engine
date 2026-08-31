import { Injectable } from '@nestjs/common';
import { WorkflowEventQueue } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowStepService } from 'src/modules/workflow-executions/services/workflow-step.service';
import {
  WorkflowEventQueueStatus,
  WorkflowEventType,
  WorkflowInstanceTokenStatus,
} from 'src/common/constants/workflow';

@Injectable()
export class ReceiveTaskEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stepService: WorkflowStepService,
  ) {}

  async processReceiveTaskEvent(event: WorkflowEventQueue) {
    if (event.eventType !== WorkflowEventType.RECEIVE_TASK) return;

    try {
      const { code, correlationKey } = event.eventData as {
        code?: string;
        correlationKey?: string;
      };

      const receiveTaskDef =
        await this.prisma.workflowEventReceiveTask.findUnique({
          where: { code },
        });

      if (!receiveTaskDef) {
        await this.prisma.workflowEventQueue.deleteMany({
          where: { id: event.id },
        });
        return;
      }

      const waitingTokens = await this.prisma.workflowInstanceToken.findMany({
        where: {
          status: WorkflowInstanceTokenStatus.WAITING,
          workflowInstanceStep: {
            workflowVersionStep: {
              bpmnStepType: 'receiveTask',
            },
            AND: [
              {
                data: {
                  path: ['messageSubscriptionCode'],
                  equals: code,
                },
              },
              {
                OR: [
                  {
                    data: {
                      path: ['correlationKeyValue'],
                      equals: correlationKey,
                    },
                  },
                  {
                    data: { path: ['correlationKey'], equals: correlationKey },
                  },
                ],
              },
            ],
          },
        },
        include: {
          workflowInstanceStep: {
            include: {
              workflowVersionStep: true,
            },
          },
        },
      });

      if (waitingTokens.length === 0) {
        return {
          success: false,
          message:
            'No waiting tokens found for this receive task; event will be retried',
        };
      }

      for (const token of waitingTokens) {
        if (event.status === WorkflowEventQueueStatus.NEW) {
          await this.prisma.workflowEventQueue.update({
            where: { id: event.id },
            data: { status: WorkflowEventQueueStatus.PROCESSING },
          });
        }

        if (token.workflowInstanceStepId) {
          await this.stepService.exitStep({
            token: token,
          });
        }
      }

      await this.prisma.workflowEventQueue.delete({
        where: { id: event.id },
      });

      return { success: true, message: 'Received task processed successfully' };
    } catch (error: any) {
      await this.prisma.workflowEventQueue.update({
        where: { id: event.id },
        data: { status: WorkflowEventQueueStatus.ERROR },
      });
      return { success: false, message: error.message };
    }
  }

  async createEventReceiveTask(params: {
    code: string;
    workflowGroupCode: string;
  }) {
    const { code, workflowGroupCode } = params;
    return await this.prisma.workflowEventReceiveTask.upsert({
      where: { code },
      update: {
        workflowGroupCode,
      },
      create: {
        code,
        workflowGroupCode,
      },
    });
  }

  async getEventReceiveTasks() {
    return await this.prisma.workflowEventReceiveTask.findMany({});
  }
}
