import { Injectable } from '@nestjs/common';
import { WorkflowEventQueue } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowStepService } from 'src/modules/workflow-executions/services/workflow-step.service';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import {
  WorkflowEventQueueStatus,
  WorkflowEventType,
  WorkflowInstanceActivityStatus,
} from 'src/common/constants/workflow';
import { WorkflowInstanceData } from '../types/events-queue.types';

@Injectable()
export class UserTaskEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: InstanceTokensService,
    private readonly stepService: WorkflowStepService,
  ) {}

  async processUserTaskEvent(event: WorkflowEventQueue) {
    if (event.eventType === WorkflowEventType.USER_TASK) {
      try {
        const { workflowInstanceData, userTask, processedBy, completedFrom } =
          event.eventData as unknown as {
            workflowInstanceData: WorkflowInstanceData;
            userTask: any;
            processedBy: any;
            completedFrom: any;
          };

        const step = await this.prisma.workflowInstanceStep.findUnique({
          where: { id: workflowInstanceData.stepId },
        });

        if (!step) {
          await this.prisma.workflowEventQueue.deleteMany({
            where: { id: event.id },
          });
          return { success: false, message: 'Step not found' };
        }

        await this.prisma.workflowEventQueue.updateMany({
          where: { id: event.id },
          data: { status: WorkflowEventQueueStatus.PROCESSING },
        });

        const executionOutput = {
          userTask,
          processedBy,
          completedFrom,
          status:
            WorkflowInstanceActivityStatus[
              WorkflowInstanceActivityStatus.COMPLETED
            ].toLowerCase(),
        };

        const token = await this.tokenService.findTokenAtStep({
          workflowInstanceStepId: step.id,
          tokenId: workflowInstanceData.tokenId,
        });

        if (token) {
          await this.stepService.exitStep({
            token,
            data: {
              output: executionOutput,
            },
          });
        }

        await this.prisma.workflowEventQueue.deleteMany({
          where: { id: event.id },
        });

        return {
          success: true,
          message: 'User task event processed successfully',
        };
      } catch (error: any) {
        await this.prisma.workflowEventQueue.updateMany({
          where: { id: event.id },
          data: { status: WorkflowEventQueueStatus.ERROR },
        });
      }
    }
  }
}
