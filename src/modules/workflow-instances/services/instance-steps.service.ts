import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ResponsibleService } from 'src/modules/workflow-definitions/services/responsible.service';
import { IoType } from 'src/common/constants/workflow';

@Injectable()
export class InstanceStepsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly responsibleService: ResponsibleService,
  ) {}

  async getInstanceSteps(instanceId: number) {
    const workflowInstance = await this.prisma.workflowInstance.findUnique({
      where: { id: instanceId },
      select: { xmlContent: true },
    });

    const workflowInstanceActivities =
      await this.prisma.workflowInstanceActivity.findMany({
        where: { workflowInstanceId: instanceId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        include: {
          workflowInstanceToken: true,
          workflowInstanceStep: {
            include: {
              workflowVersionStep: {
                select: {
                  bpmnStepType: true,
                  bpmnStepId: true,
                  bpmnStepName: true,
                  bpmnStepDocumentation: true,
                },
              },
            },
          },
        },
      });

    if (workflowInstanceActivities.length > 0) {
      const steps = workflowInstanceActivities.map((activity) => {
        const step = activity.workflowInstanceStep;
        const stepData = (step?.data ?? {}) as Record<string, any>;
        const activityData = (activity.data ?? {}) as Record<string, any>;

        //OUTPUT rows show the activity result + only the structural step fields
        // (see outputStepFields)
        let data: Record<string, any>;
        if (activity.io === IoType.OUTPUT) {
          data = { ...this.outputStepFields(stepData), ...activityData };
        } else {
          data = { ...stepData };
          if (activityData.actionFields !== undefined) {
            data.actionFields = activityData.actionFields;
          }
        }

        return {
          ...step,
          data,
          workflowInstanceActivity: activity,
          // workflowInstance: { xmlContent: workflowInstance?.xmlContent },
        };
      });
      return this.responsibleService.enrichWithResponsibles(steps);
    }

    const workflowsInstancesSteps =
      await this.prisma.workflowInstanceStep.findMany({
        where: { workflowInstanceId: instanceId },
        orderBy: { createdAt: 'asc' },
        include: {
          workflowVersionStep: {
            select: {
              bpmnStepType: true,
              bpmnStepId: true,
              bpmnStepName: true,
              bpmnStepDocumentation: true,
            },
          },
        },
      });

    if (!workflowsInstancesSteps.length) {
      throw new NotFoundException('Workflow instance steps not found');
    }

    const steps = workflowsInstancesSteps.map((step) => ({
      ...step,
      workflowTokenActivity: null,
      workflowInstance: { xmlContent: workflowInstance?.xmlContent },
    }));
    return this.responsibleService.enrichWithResponsibles(steps);
  }

  async updateInstanceStep(params: { instanceStepId: number; data: any }) {
    const { instanceStepId, data } = params;
    const currentStep = await this.prisma.workflowInstanceStep.findUnique({
      where: { id: Number(instanceStepId) },
      select: { data: true },
    });

    if (!currentStep) {
      return new NotFoundException(
        `Workflow instance step with id ${instanceStepId} not found`,
      );
    }

    // @ts-ignore
    let stepData = { ...currentStep.data };

    if (data.responsibleUserId) {
      stepData.currentData.responsibleUserId = data.responsibleUserId;
    }

    const updatedStep = await this.prisma.workflowInstanceStep.update({
      where: { id: Number(instanceStepId) },
      data: { data: stepData },
    });

    return updatedStep;
  }

  async createInstanceSteps({
    workflowInstanceId,
    workflowVersionId,
  }: {
    workflowInstanceId: number;
    workflowVersionId: number;
  }) {
    const workflowVersionSteps = await this.prisma.workflowVersionStep.findMany(
      {
        where: {
          workflowVersionId: workflowVersionId,
        },
      },
    );

    const stepsData = workflowVersionSteps.map((step) => {
      const { actionFields, ...metadata } = (step.data as any) || {};

      const isUserTask = step.bpmnStepType === 'userTask';

      const transformedData = {
        ...metadata,
        ...(actionFields !== undefined && { actionFields }),
        ...(isUserTask &&
          actionFields &&
          Object.keys(actionFields).length > 0 && {
            currentData: actionFields,
            // initialData: actionFields,
          }),
      };

      return {
        workflowInstanceId: workflowInstanceId,
        workflowVersionStepId: step.id,
        data: transformedData,
      };
    });

    await this.prisma.workflowInstanceStep.createMany({
      data: stepsData,
    });
  }

  async getInstanceStepData(bpmnStepId: string) {
    const workflowInstanceStep =
      await this.prisma.workflowInstanceStep.findFirst({
        where: {
          workflowVersionStep: {
            bpmnStepId,
          },
        },
        include: {
          workflowVersionStep: {
            select: {
              bpmnStepId: true,
              bpmnStepName: true,
              bpmnStepType: true,
            },
          },
        },
        orderBy: {
          workflowInstance: {
            workflowVersion: {
              version: 'desc',
            },
          },
        },
      });

    if (!workflowInstanceStep) {
      throw new NotFoundException(
        `Workflow instance step with bpmnStepId ${bpmnStepId} not found`,
      );
    }

    const stepData = workflowInstanceStep.data as {
      [key: string]: any;
    };

    return {
      stepData,
    };
  }

  async getInstanceStepById(workflowInstanceStepId: number) {
    return this.prisma.workflowInstanceStep.findUnique({
      where: { id: workflowInstanceStepId },
      include: {
        workflowVersionStep: true,
        workflowInstance: {
          include: {
            workflowInstanceRef: true,
          },
        },
      },
    });
  }

  async getInstanceStepByBPMNstepId(
    workflowInstanceStepBPMNstepId: string,
    workflowInstanceId: number,
  ) {
    return this.prisma.workflowInstanceStep.findMany({
      where: {
        workflowInstanceId,
        workflowVersionStep: { bpmnStepId: workflowInstanceStepBPMNstepId },
      },
      include: {
        workflowVersionStep: {
          select: { bpmnStepId: true },
        },
      },
    });
  }

  async getInstanceActivity(params: {
    bpmnStepId: string;
    workflowInstanceId: number;
    io: number;
    tokenId?: number;
  }) {
    const { bpmnStepId, workflowInstanceId, io, tokenId } = params;
    return this.prisma.workflowInstanceActivity.findFirst({
      where: {
        workflowInstanceId,
        io,
        ...(tokenId && { workflowInstanceTokenId: tokenId }),
        workflowInstanceStep: {
          workflowVersionStep: {
            bpmnStepId,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async getInstanceActivityData(instanceActivityId: number) {
    const workflowInstanceActivity =
      await this.prisma.workflowInstanceActivity.findUnique({
        where: { id: Number(instanceActivityId) },
        include: {
          workflowInstanceStep: {
            include: {
              workflowVersionStep: {
                select: {
                  bpmnStepId: true,
                  bpmnStepName: true,
                  bpmnStepType: true,
                  bpmnStepDocumentation: true,
                },
              },
            },
          },
          workflowInstanceToken: true,
        },
      });

    if (!workflowInstanceActivity) {
      throw new Error(
        `WorkflowInstanceActivity with ID ${instanceActivityId} not found`,
      );
    }

    const workflowInstanceStep = workflowInstanceActivity.workflowInstanceStep;
    const stepData = (workflowInstanceStep.data ?? {}) as Record<string, any>;
    const activityData = (workflowInstanceActivity.data ?? {}) as Record<
      string,
      any
    >;

    // INPUT shows the full step config + the resolved values recorded on the
    // activity. OUTPUT shows the activity result plus only the structural step
    // fields
    const data =
      workflowInstanceActivity.io === IoType.OUTPUT
        ? { ...this.outputStepFields(stepData), ...activityData }
        : { ...stepData, ...activityData };

    return {
      workflowVersionStep: workflowInstanceStep.workflowVersionStep,
      data,
    };
  }

  // Structural step fields kept on OUTPUT rows
  private outputStepFields(stepData: Record<string, any>) {
    return {
      incoming: stepData.incoming,
      outgoing: stepData.outgoing,
      groupCode: stepData.groupCode,
      actionCode: stepData.actionCode,
      onFailure: stepData.onFailure,
      subProcessId: stepData.subProcessId,
    };
  }

  async findStartEvent(workflowInstanceId: number) {
    const startEvents = await this.prisma.workflowInstanceStep.findMany({
      where: {
        workflowInstanceId,
        workflowVersionStep: {
          bpmnStepType: 'startEvent',
        },
      },
      include: {
        workflowVersionStep: true,
        workflowInstance: {
          include: {
            workflowInstanceRef: true,
          },
        },
      },
    });

    // The instance starts at the ROOT start event
    return (
      startEvents.find(
        (step) => !(step.workflowVersionStep?.data as any)?.subProcessId,
      ) ?? null
    );
  }
}
