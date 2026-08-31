import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { VersionsService } from 'src/modules/workflow-definitions/services/versions.service';
import {
  WorkflowInstanceStatus,
  WorkflowInstanceTokenStatus,
} from 'src/common/constants/workflow';
@Injectable()
export class InstancesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => VersionsService))
    private readonly versionService: VersionsService,
  ) {}

  private readonly logger = new Logger(InstancesService.name);

  async getInstancesByWorkflowId(workflowId: number) {
    const workflowInstances = await this.prisma.workflowInstanceRef.findMany({
      where: {
        workflowInstance: {
          workflowVersion: {
            workflowId,
          },
        },
      },
      include: {
        workflowInstance: {
          include: {
            workflowVersion: {
              include: {
                workflow: true,
              },
            },
          },
        },
        workflowRef: {
          include: {
            workflowGroup: true,
          },
        },
      },
    });

    const transformedData = workflowInstances.map((ref) => {
      const { workflowInstance, workflowRef } = ref;
      const { workflowVersion } = workflowInstance;

      return {
        id: workflowInstance.id,
        status: workflowInstance.status,
        refCode: ref.refCode,
        refUuid: ref.refUuid,
        workflowVersionId: workflowInstance.workflowVersionId,
        data: workflowInstance.data,
        eventType: workflowInstance.eventType,
        eventData: workflowInstance.eventData,
        createdAt: workflowInstance.createdAt,
        updatedAt: workflowInstance.updatedAt,
        xmlContent: workflowInstance.xmlContent,

        workflowVersion: {
          id: workflowVersion.id,
          workflowId: workflowVersion.workflowId,
          version: workflowVersion.version,
          createdAt: workflowVersion.createdAt,
          updatedAt: workflowVersion.updatedAt,
          workflow: workflowVersion.workflow,
        },

        workflowRef: {
          id: workflowRef.id,
          code: workflowRef.code,
          name: workflowRef.name,
          singleDataUrl: workflowRef.singleDataUrl,
          allDataUrl: workflowRef.allDataUrl,
          createdAt: workflowRef.createdAt,
          updatedAt: workflowRef.updatedAt,
          workflowGroup: workflowRef.workflowGroup,
        },
      };
    });

    return transformedData;
  }

  async getInstanceById(instanceId: number) {
    const workflowInstance = await this.prisma.workflowInstance.findUnique({
      where: { id: instanceId },
      include: {
        workflowVersion: true,
      },
    });

    if (!workflowInstance) {
      throw new NotFoundException('Workflow not found');
    }

    return workflowInstance;
  }

  async getInstanceByRefUuid(workflowInstanceRefUuid: string) {
    const workflowInstanceRef = await this.prisma.workflowInstanceRef.findFirst(
      {
        where: { refUuid: workflowInstanceRefUuid },
      },
    );

    if (workflowInstanceRef === null) return;

    const workflowInstance = await this.prisma.workflowInstance.findUnique({
      where: { id: workflowInstanceRef?.workflowInstanceId },
      include: {
        workflowInstanceStep: true,
      },
    });

    if (!workflowInstance) {
      const isInEventQueue = await this.prisma.workflowEventQueue.findFirst({
        where: { refUuid: workflowInstanceRefUuid },
      });

      if (isInEventQueue) {
        return {
          status: 'PENDING',
        };
      }
      throw new NotFoundException('Workflow instance not found');
    }

    return workflowInstance;
  }

  async getAllInstances() {
    const workflowInstances = await this.prisma.workflowInstanceRef.findMany({
      where: {
        workflowInstance: {
          workflowVersion: {
            workflow: {
              displayInstances: true,
              deletedAt: null,
            },
          },
        },
      },
      include: {
        workflowInstance: {
          include: {
            workflowVersion: {
              include: {
                workflow: true,
              },
            },
          },
        },
        workflowRef: {
          include: {
            workflowGroup: true,
          },
        },
      },
    });

    const transformedData = workflowInstances.map((ref) => {
      const { workflowInstance, workflowRef } = ref;
      const { workflowVersion } = workflowInstance;

      return {
        id: workflowInstance.id,
        status: workflowInstance.status,
        refCode: ref.refCode,
        refUuid: ref.refUuid,
        workflowVersionId: workflowInstance.workflowVersionId,
        data: workflowInstance.data,
        eventType: workflowInstance.eventType,
        eventData: workflowInstance.eventData,
        createdAt: workflowInstance.createdAt,
        updatedAt: workflowInstance.updatedAt,
        xmlContent: workflowInstance.xmlContent,

        workflowVersion: {
          id: workflowVersion.id,
          workflowId: workflowVersion.workflowId,
          version: workflowVersion.version,
          createdAt: workflowVersion.createdAt,
          updatedAt: workflowVersion.updatedAt,
          workflow: workflowVersion.workflow,
        },

        workflowRef: {
          id: workflowRef.id,
          code: workflowRef.code,
          name: workflowRef.name,
          allDataUrl: workflowRef.allDataUrl,
          singleDataUrl: workflowRef.singleDataUrl,
          createdAt: workflowRef.createdAt,
          updatedAt: workflowRef.updatedAt,
          workflowGroup: workflowRef.workflowGroup,
        },
      };
    });

    return transformedData;
  }

  async deleteInstance(workflowInstanceId: number) {
    return this.prisma.$transaction(async (prisma) => {
      const workflowInstance = await prisma.workflowInstance.findUnique({
        where: { id: workflowInstanceId },
      });

      if (!workflowInstance) {
        throw new NotFoundException('Workflow instance not found');
      }

      //delete token activities
      await prisma.workflowInstanceActivity.deleteMany({
        where: { workflowInstanceId },
      });

      //delete tokens
      await prisma.workflowInstanceToken.deleteMany({
        where: { workflowInstanceId },
      });

      // Delete all related steps first
      await prisma.workflowInstanceStep.deleteMany({
        where: { workflowInstanceId },
      });

      //delete all related refs
      await prisma.workflowInstanceRef.deleteMany({
        where: { workflowInstanceId },
      });

      // Then delete the instance
      await prisma.workflowInstance.delete({
        where: { id: workflowInstanceId },
      });

      return {
        message: 'Workflow instance and all related data deleted successfully',
      };
    });
  }

  async findInstanceById(workflowInstanceId: number) {
    return this.prisma.workflowInstance.findUnique({
      where: { id: workflowInstanceId },
    });
  }

  async restartInstance(workflowInstanceId: number) {
    const instanceId = Number(workflowInstanceId);

    return await this.prisma.$transaction(async (tx) => {
      await tx.workflowInstanceToken.updateMany({
        where: { workflowInstanceId: instanceId },
        data: {
          status: WorkflowInstanceTokenStatus.COMPLETED,
          workflowInstanceStepId: null,
        },
      });

      const steps = await tx.workflowInstanceStep.findMany({
        where: { workflowInstanceId: instanceId },
        select: { id: true, data: true },
      });

      for (const step of steps) {
        const stepData = step.data as any;

        if (stepData?.initialData) {
          await tx.workflowInstanceStep.update({
            where: { id: step.id },
            data: {
              data: {
                ...stepData,
                currentData: stepData.initialData,
              },
            },
          });
        }
      }

      const workflowInstance = await tx.workflowInstance.findUnique({
        where: { id: instanceId },
        select: { data: true },
      });

      const instanceData = workflowInstance?.data as any;
      const executions = instanceData?.executions || [];

      const newExecution = {
        startDate: new Date().toISOString(),
        executionNr: executions.length + 1,
      };

      await tx.workflowInstance.update({
        where: { id: instanceId },
        data: {
          status: WorkflowInstanceStatus.CREATED,
          data: {
            ...instanceData,
            executions: [...executions, newExecution],
          },
        },
      });
    });
  }

  async createInstance(params: {
    workflowVersionId: number;
    refCode: string;
    refUuid: string;
    eventType: number;
    eventData: any;
  }) {
    const { workflowVersionId, refCode, refUuid, eventType, eventData } =
      params;

    if (!(await this.versionService.isVersionRunnable(workflowVersionId))) {
      throw new BadRequestException(
        `Workflow version ${workflowVersionId} cannot be started: no root start event.`,
      );
    }

    const workflowVersion = await this.prisma.workflowVersion.findUnique({
      where: { id: workflowVersionId },
      include: {
        workflowFile: true,
        workflow: true,
      },
    });
    const xmlContent = workflowVersion?.workflowFile?.content;
    const workflowInstance = await this.prisma.workflowInstance.create({
      data: {
        workflowVersionId: workflowVersionId,
        status: WorkflowInstanceStatus.CREATED,
        eventType: eventType,
        eventData: eventData,
        xmlContent: xmlContent,
        data: {
          executions: [
            {
              startDate: new Date().toISOString(),
              executionNr: 1,
            },
          ],
        },
      },
    });

    await this.prisma.workflowInstanceRef.create({
      data: {
        workflowInstanceId: workflowInstance.id,
        refCode: refCode,
        refUuid: refUuid,
      },
    });

    // Clean up old instances if configured
    if (
      workflowVersion?.workflow?.deleteOldInstances === true &&
      workflowVersion?.workflow?.maxNoOfInstances !== null &&
      workflowVersion?.workflow?.maxNoOfInstances !== undefined &&
      workflowVersion?.workflow?.maxNoOfInstances > 0
    ) {
      await this.deleteOldInstances({
        workflowId: workflowVersion.workflow.id,
        maxNoOfInstances: workflowVersion.workflow.maxNoOfInstances,
      });
    }

    return workflowInstance;
  }

  private async deleteOldInstances(params: {
    workflowId: number;
    maxNoOfInstances: number;
  }) {
    const { workflowId, maxNoOfInstances } = params;
    const completedInstances = await this.prisma.workflowInstance.findMany({
      where: {
        status: WorkflowInstanceStatus.COMPLETED,
        workflowVersion: {
          workflowId: workflowId,
        },
      },
      orderBy: {
        updatedAt: 'asc',
      },
      select: {
        id: true,
      },
    });

    const completedInstancesToKeep = maxNoOfInstances - 1;

    if (completedInstances.length > completedInstancesToKeep) {
      const instancesToDelete = completedInstances.slice(
        0,
        completedInstances.length - completedInstancesToKeep,
      );
      const instanceIdsToDelete = instancesToDelete.map(
        (instance) => instance.id,
      );

      this.logger.debug(
        `Deleting old instances with params: ${JSON.stringify(params)}`,
      );

      // Delete all old instances along with all associated data
      return await this.prisma.$transaction(async (prisma) => {
        await prisma.workflowInstanceActivity.deleteMany({
          where: { workflowInstanceId: { in: instanceIdsToDelete } },
        });

        await prisma.workflowInstanceToken.deleteMany({
          where: { workflowInstanceId: { in: instanceIdsToDelete } },
        });

        await prisma.workflowInstanceStep.deleteMany({
          where: { workflowInstanceId: { in: instanceIdsToDelete } },
        });

        await prisma.workflowInstanceRef.deleteMany({
          where: { workflowInstanceId: { in: instanceIdsToDelete } },
        });

        await prisma.workflowInstance.deleteMany({
          where: { id: { in: instanceIdsToDelete } },
        });
      });
    }
  }

  async getAllInstancesByRefUuid(refUuid: string) {
    const workflowInstanceRefs = await this.prisma.workflowInstanceRef.findMany(
      {
        where: { refUuid },
        include: {
          workflowInstance: true,
        },
      },
    );

    // return workflowInstanceRefs.map((ref) => ref.workflowInstance);
    return workflowInstanceRefs;
  }

  async createInstanceRef(params: {
    workflowInstanceId: number;
    refCode: string;
    refUuid: string;
  }) {
    const { workflowInstanceId, refCode, refUuid } = params;
    const workflowInstanceRef = await this.prisma.workflowInstanceRef.create({
      data: {
        workflowInstanceId,
        refCode,
        refUuid,
      },
    });
    return workflowInstanceRef;
  }
}
