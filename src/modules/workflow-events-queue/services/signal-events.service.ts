import { Injectable, Logger, NotFoundException } from '@nestjs/common';

import { WorkflowEventQueue } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowExecutionsService } from 'src/modules/workflow-executions/services/workflow-controller.service';
import { InstancesService } from 'src/modules/workflow-instances/services/instances.service';
import { InstanceStepsService } from 'src/modules/workflow-instances/services/instance-steps.service';
import {
  WorkflowEventQueueStatus,
  WorkflowEventType,
  WorkflowVersionStatus,
  WorkflowStatus,
} from 'src/common/constants/workflow';
import { WorkflowEventData } from '../types/events-queue.types';
import { CreateSignalDto } from '../dto/signal-events.dto';
import { UpdateSignal } from '../types/signal-events.types';

@Injectable()
export class SignalEventsService {
  private readonly logger = new Logger(SignalEventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly executionService: WorkflowExecutionsService,
    private readonly instanceService: InstancesService,
    private readonly instanceStepService: InstanceStepsService,
  ) {}

  async processSignalEvent(event: WorkflowEventQueue) {
    if (event.eventType === WorkflowEventType.SIGNAL) {
      try {
        const code = (event.eventData as { code?: string }).code;

        const signalEvent = await this.prisma.workflowEventSignal.findUnique({
          where: {
            code,
          },
        });

        if (!signalEvent) {
          await this.prisma.workflowEventQueue.deleteMany({
            where: { id: event.id },
          });
          return;
        }

        if (signalEvent.active === false) {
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

        const latestVersions = await this.prisma.workflowVersion.groupBy({
          by: ['workflowId'],
          where: {
            publishStatus: WorkflowVersionStatus.PUBLISHED,
          },
          _max: {
            version: true,
          },
        });

        const latestWorkflowVersions =
          await this.prisma.workflowVersion.findMany({
            where: {
              AND: [
                {
                  OR: latestVersions
                    .filter((mv) => mv._max.version !== null)
                    .map((mv) => ({
                      workflowId: mv.workflowId,
                      version: mv._max.version as number,
                    })),
                },
                {
                  workflow: {
                    status: WorkflowStatus.ACTIVE,
                    deletedAt: null,
                  },
                },
              ],
            },
            include: {
              workflowVersionStep: {
                where: {
                  bpmnStepType: 'startEvent',
                },
              },
            },
          });

        const signalStartEvents = latestWorkflowVersions.flatMap(
          (workflowVersion) => {
            return workflowVersion.workflowVersionStep
              .filter((step) => {
                try {
                  const stepData =
                    typeof step.data === 'string'
                      ? JSON.parse(step.data)
                      : step.data || {};

                  return stepData.eventDefinitions?.some(
                    (def: any) =>
                      def.$type === 'bpmn:SignalEventDefinition' &&
                      def.signalCode ===
                        (event.eventData as WorkflowEventData)?.code,
                  );
                } catch (e: any) {
                  this.logger.error(
                    ` Error parsing step data for step ${step.id}: ${e.message}`,
                  );
                  return false;
                }
              })
              .map((step) => ({
                workflowVersionId: workflowVersion.id,
                workflowId: workflowVersion.workflowId,
                stepId: step.id,
                stepName: step.bpmnStepName,
                signalCode: (event.eventData as WorkflowEventData)?.code,
              }));
          },
        );

        if (signalStartEvents.length === 0) {
          return {
            workflowInstanceIds: [],
            totalProcessed: 0,
            totalFailed: 0,
            message: 'No matching workflows found for this signal',
          };
        }

        const createdInstances = await Promise.all(
          signalStartEvents.map(async (signal) => {
            try {
              const workflowInstance =
                await this.instanceService.createInstance({
                  workflowVersionId: signal.workflowVersionId,
                  refCode: event.refCode,
                  refUuid: event.refUuid,
                  eventType: event.eventType,
                  eventData: event.eventData,
                });

              const payloadData: any =
                event.data === null ? undefined : event.data;

              await this.instanceStepService.createInstanceSteps({
                workflowInstanceId: workflowInstance.id,
                workflowVersionId: signal.workflowVersionId,
              });

              await this.executionService.workflowController({
                workflowInstance,
                eventPayloadData: payloadData,
              });

              return workflowInstance.id;
            } catch (error: any) {
              this.logger.error(
                `Failed to process signal ${signal.signalCode} for workflow ${signal.workflowId}:`,
                error,
              );
              return null;
            }
          }),
        );

        const successfulInstances = createdInstances.filter(
          (id) => id !== null,
        );

        await this.prisma.workflowEventQueue.delete({
          where: { id: event.id },
        });

        return {
          workflowInstanceIds: successfulInstances,
          totalProcessed: successfulInstances.length,
          totalFailed: createdInstances.length - successfulInstances.length,
        };
      } catch (error: any) {
        this.logger.error(
          ` Signal event processing failed for queue event ${event.id}: ${error.message}`,
        );
        await this.prisma.workflowEventQueue.update({
          where: { id: event.id },
          data: {
            status: WorkflowEventQueueStatus.ERROR,
          },
        });
      }
    }
  }

  async getAllSignals() {
    const signals = await this.prisma.workflowEventSignal.findMany();

    const latestVersions = await this.prisma.workflowVersion.groupBy({
      by: ['workflowId'],
      where: {
        publishStatus: WorkflowVersionStatus.PUBLISHED,
        workflow: {
          status: WorkflowStatus.ACTIVE,
          deletedAt: null,
        },
      },
      _max: {
        version: true,
      },
    });

    const latestWorkflowVersions = await this.prisma.workflowVersion.findMany({
      where: {
        AND: [
          {
            OR: latestVersions
              .filter((mv) => mv._max.version !== null)
              .map((mv) => ({
                workflowId: mv.workflowId,
                version: mv._max.version as number,
              })),
          },
          {
            workflow: {
              status: WorkflowStatus.ACTIVE,
              deletedAt: null,
            },
          },
        ],
      },
      include: {
        workflow: true,
        workflowVersionStep: {
          where: {
            bpmnStepType: 'startEvent',
          },
        },
      },
    });

    const listeningSignalWorkflowsMap = new Map<
      string,
      Array<{
        workflowId: number;
        workflowName: string;
      }>
    >();

    signals.forEach((signal) => {
      listeningSignalWorkflowsMap.set(signal.code, []);
    });

    latestWorkflowVersions.forEach((workflowVersion) => {
      workflowVersion.workflowVersionStep.forEach((step) => {
        try {
          const stepData =
            typeof step.data === 'string'
              ? JSON.parse(step.data)
              : step.data || {};

          const signalDefinitions =
            stepData.eventDefinitions?.filter(
              (def: any) => def.$type === 'bpmn:SignalEventDefinition',
            ) || [];

          signalDefinitions.forEach((def: any) => {
            if (
              def.signalCode &&
              listeningSignalWorkflowsMap.has(def.signalCode)
            ) {
              const workflows = listeningSignalWorkflowsMap.get(
                def.signalCode,
              )!;
              workflows.push({
                workflowId: workflowVersion.workflowId,
                workflowName: workflowVersion.workflow.name,
              });
            }
          });
        } catch (e) {
          this.logger.error(
            `Error parsing step data for step ${step.id}: ${(e as any).message}`,
          );
        }
      });
    });

    const signalsWithWorkflows = signals.map((signal) => ({
      ...signal,
      workflows: listeningSignalWorkflowsMap.get(signal.code) || [],
      workflowsCount: listeningSignalWorkflowsMap.get(signal.code)?.length || 0,
    }));

    return signalsWithWorkflows;
  }

  async getSignalById(signalId: number) {
    const signal = await this.prisma.workflowEventSignal.findUnique({
      where: {
        id: Number(signalId),
      },
    });

    if (!signal) {
      throw new NotFoundException(`Signal with ID ${signalId} not found`);
    }

    const latestVersions = await this.prisma.workflowVersion.groupBy({
      by: ['workflowId'],
      where: {
        publishStatus: WorkflowVersionStatus.PUBLISHED,
        workflow: {
          status: WorkflowStatus.ACTIVE,
          deletedAt: null,
        },
      },
      _max: {
        version: true,
      },
    });

    const latestWorkflowVersions = await this.prisma.workflowVersion.findMany({
      where: {
        AND: [
          {
            OR: latestVersions
              .filter((mv) => mv._max.version !== null)
              .map((mv) => ({
                workflowId: mv.workflowId,
                version: mv._max.version as number,
              })),
          },
          {
            workflow: {
              status: WorkflowStatus.ACTIVE,
              deletedAt: null,
            },
          },
        ],
      },
      include: {
        workflow: true,
        workflowVersionStep: {
          where: {
            bpmnStepType: 'startEvent',
          },
        },
      },
    });

    const listeningSignalWorkflows = latestWorkflowVersions
      .filter((workflowVersion) => {
        return workflowVersion.workflowVersionStep.some((step) => {
          try {
            const stepData =
              typeof step.data === 'string'
                ? JSON.parse(step.data)
                : step.data || {};

            return stepData.eventDefinitions?.some(
              (def: any) =>
                def.$type === 'bpmn:SignalEventDefinition' &&
                def.signalCode === signal.code,
            );
          } catch (e) {
            this.logger.error(
              `Error parsing step data for step ${step.id}: ${(e as any).message}`,
            );
            return false;
          }
        });
      })
      .map((workflowVersion) => ({
        workflowId: workflowVersion.workflowId,
        workflowName: workflowVersion.workflow.name,
      }));

    return {
      ...signal,
      workflows: listeningSignalWorkflows,
      workflowsCount: listeningSignalWorkflows.length,
    };
  }

  async getSignalByCode(code: string) {
    const signal = await this.prisma.workflowEventSignal.findUnique({
      where: {
        code,
      },
    });

    return signal;
  }

  // async syncSignals(workflowSignals: CreateSignalDto[]) {
  //   const results = await this.prisma.$transaction(
  //     workflowSignals.map((signal) =>
  //       this.prisma.workflowEventSignal.upsert({
  //         where: { code: signal.code },
  //         create: {
  //           code: signal.code,
  //           dataStructure: signal.dataStructure,
  //         },
  //         update: {
  //           dataStructure: signal.dataStructure,
  //         },
  //       }),
  //     ),
  //   );

  //   return {
  //     success: true,
  //     data: results,
  //   };
  // }

  async updateSignal(signalId: number, updateSignalDto: UpdateSignal) {
    const data = updateSignalDto;
    const updatedSignal = await this.prisma.workflowEventSignal.update({
      where: { id: signalId },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });

    return updatedSignal;
  }
}
