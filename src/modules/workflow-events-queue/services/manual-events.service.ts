import { forwardRef, Inject, Injectable } from '@nestjs/common';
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

@Injectable()
export class ManualEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly executionService: WorkflowExecutionsService,
    private readonly instanceService: InstancesService,
    private readonly instanceStepService: InstanceStepsService,
    @Inject(forwardRef(() => VersionsService))
    private readonly versionService: VersionsService,
  ) {}

  async processManualEvent(event: WorkflowEventQueue) {
    if (event.eventType === WorkflowEventType.MANUAL) {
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

        await this.prisma.workflowEventQueue.updateMany({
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

        //delete the event from the queue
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
}
