import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { VersionsService } from 'src/modules/workflow-definitions/services/versions.service';
import { Prisma } from '@prisma/client';
import { WorkflowQueryParams } from '../types/workflow.types';
import { CreateWorkflow, UpdateWorkflow } from '../types/workflow.types';
import {
  WorkflowStatus,
  WorkflowVersionStatus,
} from 'src/common/constants/workflow';
import { InstanceStepsService } from 'src/modules/workflow-instances/services/instance-steps.service';
import { FilesService } from 'src/modules/workflow-definitions/services/files.service';
import { defaultDiagramxml } from 'src/common/bpmn/diagram-template';
import { BpmnParserService } from './bpmn-parser.service';

@Injectable()
export class WorkflowsService {
  constructor(
    private prisma: PrismaService,
    public readonly instanceStepService: InstanceStepsService,
    private readonly fileService: FilesService,
    @Inject(forwardRef(() => VersionsService))
    private readonly versionService: VersionsService,
    private readonly bpmnParser: BpmnParserService,
  ) {}

  async getWorkflows(query: WorkflowQueryParams) {
    const {
      page,
      rowsPerPage,
      search,
      paginated,
      onlyDeleted,
      message,
      refCode,
    } = query;

    if (!paginated && (!page || !rowsPerPage)) {
      throw new BadRequestException("'page' and 'rowsPerPage' are required");
    }

    if (message) {
      const whereClause: any = {
        workflow: {
          status: WorkflowStatus.ACTIVE,
          deletedAt: null,
        },
      };

      if (refCode) {
        whereClause.workflowRefCode = refCode;
      }

      const workflowMessages = await this.prisma.workflowEventMessage.findMany({
        where: whereClause,
        include: {
          workflow: {
            include: {
              workflowVersion: {
                include: {
                  workflowFile: true,
                },
                take: 1,
                orderBy: { version: 'desc' },
              },
            },
          },
          workflowRef: !!refCode,
        },
        ...(!paginated && {
          skip: (Number(page) - 1) * Number(rowsPerPage),
          take: Number(rowsPerPage),
        }),
      });

      const totalCount = await this.prisma.workflowEventMessage.count({
        where: whereClause,
      });

      return {
        data: workflowMessages.map((wm) => ({
          ...wm.workflow,
          messageCode: wm.code,
          workflowRef: wm.workflowRef,
          workflowVersion: wm.workflow.workflowVersion,
          workflowFile: wm.workflow.workflowVersion[0]?.workflowFile,
        })),
        totalCount,
      };
    }

    const workflows = await this.prisma.workflow.findMany({
      ...(!paginated && {
        skip: (Number(page) - 1) * Number(rowsPerPage),
        take: Number(rowsPerPage),
      }),
      where: {
        ...(search && { name: { contains: search, mode: 'insensitive' } }),
        deletedAt: onlyDeleted ? { not: null } : null,
      },
      include: {
        workflowEventTimer: true,
        workflowVersion: {
          take: 1,
          orderBy: { version: 'desc' },
        },
      },
    });

    const totalCount = await this.prisma.workflow.count({
      where: {
        ...(search && { name: { contains: search, mode: 'insensitive' } }),
        deletedAt: onlyDeleted ? { not: null } : null,
      },
    });

    // Get instance counts for all workflows
    const workflowIds = workflows.map((w) => w.id);
    const countsByWorkflowId = new Map<number, number>();

    if (workflowIds.length > 0) {
      const counts = await this.prisma.$queryRaw<
        Array<{ workflowId: number; count: number }>
      >(
        Prisma.sql`
            SELECT 
              wv."workflowId", 
              COUNT(wi.id)::int as count
            FROM "WorkflowVersion" wv
            LEFT JOIN "WorkflowInstance" wi ON wi."workflowVersionId" = wv.id
            WHERE wv."workflowId" IN (${Prisma.join(workflowIds)})
            GROUP BY wv."workflowId"
          `,
      );

      counts.forEach((row) => {
        countsByWorkflowId.set(row.workflowId, row.count);
      });
    }

    // Add instances count to each workflow
    const workflowsWithInstances = workflows.map((workflow) => ({
      ...workflow,
      instances: countsByWorkflowId.get(workflow.id) || 0,
    }));

    return {
      data: workflowsWithInstances,
      totalCount,
    };
  }

  async getWorkflowsMessageStartEvent(params: {
    refCode: string;
    page?: number;
    rowsPerPage?: number;
    paginated?: boolean;
  }) {
    const { refCode, page, rowsPerPage, paginated } = params;

    const whereClause: any = {
      workflow: {
        status: WorkflowStatus.ACTIVE,
        deletedAt: null,
      },
    };

    if (refCode) {
      whereClause.workflowRefCode = refCode;
    }

    const [workflowMessages, totalCount] = await Promise.all([
      this.prisma.workflowEventMessage.findMany({
        where: whereClause,
        include: {
          workflow: {
            include: {
              workflowEventTimer: true,
              workflowVersion: {
                include: { workflowFile: true },
                take: 1,
                orderBy: { version: 'desc' },
              },
            },
          },
          workflowRef: !!refCode,
        },
        ...(!paginated &&
          page &&
          rowsPerPage && {
            skip: (page - 1) * rowsPerPage,
            take: rowsPerPage,
          }),
      }),
      this.prisma.workflowEventMessage.count({ where: whereClause }),
    ]);

    const workflowIds = workflowMessages.map((wm) => wm.workflow.id);
    const countsByWorkflowId = new Map<number, number>();

    if (workflowIds.length > 0) {
      const counts = await this.prisma.$queryRaw<
        Array<{ workflowId: number; count: number }>
      >(
        Prisma.sql`
          SELECT
            wv."workflowId",
            COUNT(wi.id)::int as count
          FROM "WorkflowVersion" wv
          LEFT JOIN "WorkflowInstance" wi ON wi."workflowVersionId" = wv.id
          WHERE wv."workflowId" IN (${Prisma.join(workflowIds)})
          GROUP BY wv."workflowId"
        `,
      );
      counts.forEach((row) =>
        countsByWorkflowId.set(row.workflowId, row.count),
      );
    }

    return {
      data: workflowMessages.map((wm) => ({
        ...wm.workflow,
        messageCode: wm.code,
        workflowRef: wm.workflowRef,
        workflowVersion: wm.workflow.workflowVersion,
        workflowFile: wm.workflow.workflowVersion[0]?.workflowFile,
        instances: countsByWorkflowId.get(wm.workflow.id) || 0,
      })),
      totalCount,
    };
  }

  async getWorkflowById(workflowId: number) {
    const workflow = await this.prisma.workflow.findUnique({
      where: {
        id: Number(workflowId),
        deletedAt: null,
      },
      include: {
        workflowEventTimer: true,
        workflowVersion: {
          take: 1,
          orderBy: { version: 'desc' },
          include: {
            workflowFile: true,
          },
        },
        workflowEventMessage: true,
      },
    });

    if (!workflow) {
      return { workflow: null };
    }

    const counts = await this.prisma.$queryRaw<Array<{ count: number }>>(
      Prisma.sql`
    SELECT COUNT(wi.id)::int as count
    FROM "WorkflowVersion" wv
    LEFT JOIN "WorkflowInstance" wi ON wi."workflowVersionId" = wv.id
    WHERE wv."workflowId" = ${workflow.id}
  `,
    );

    return {
      workflow: {
        ...workflow,
        instances: Number(counts[0]?.count || 0),
      },
    };
  }

  async getWorkflowByCode(code: string) {
    const workflow = await this.prisma.workflow.findUnique({
      where: {
        code,
      },
      include: {
        workflowVersion: {
          take: 1,
          orderBy: { version: 'desc' },
        },
      },
    });

    return workflow;
  }

  async getWorkflowByMessageCode({
    messageCode,
    includeDeleted = false,
  }: {
    messageCode: string;
    includeDeleted?: boolean;
  }) {
    const workflowMessage = await this.prisma.workflowEventMessage.findUnique({
      where: {
        code: messageCode,
      },
      include: {
        workflow: {
          include: {
            workflowVersion: {
              take: 1,
              orderBy: { version: 'desc' },
              include: {
                workflowFile: true,
              },
            },
          },
        },
      },
    });

    const workflow = workflowMessage?.workflow ?? null;

    if (
      !workflow ||
      (workflow.deletedAt !== null && !includeDeleted) ||
      workflow.status !== WorkflowStatus.ACTIVE
    ) {
      return null;
    }

    return workflow;
  }

  async getWorkflowByRefUuid(refUuid: string) {
    const workflow = await this.prisma.workflow.findFirst({
      where: {
        uuid: refUuid,
      },
    });

    return workflow;
  }

  async createWorkflow(createWorkflowDto: CreateWorkflow) {
    const { xmlContent, ...data } = createWorkflowDto;

    const newWorkflow = await this.prisma.workflow.create({
      data: { ...data },
    });

    //create the first workflow file
    const workflowFile = await this.fileService.createFile({
      name: `${newWorkflow.name}_draft.bpmn`,
      content: xmlContent || defaultDiagramxml,
    });

    //create the first version of the workflow
    await this.versionService.createVersion({
      workflowId: newWorkflow.id,
      version: 1,
      publishStatus: WorkflowVersionStatus.DRAFT,
      workflowFileId: workflowFile.id,
    });

    if (xmlContent) {
      try {
        const extractedElements =
          await this.bpmnParser.extractProcessElements(xmlContent);

        const workflowVersion = await this.versionService.getLatestVersion(
          newWorkflow.id,
        );

        if (
          workflowVersion?.publishStatus === WorkflowVersionStatus.PUBLISHED
        ) {
          await this.versionService.createNewPublishedVersion({
            workflowId: newWorkflow.id,
            extractedElements: extractedElements,
            xml: xmlContent,
          });
        } else {
          await this.versionService.publishExistingVersion({
            workflowId: newWorkflow.id,
            extractedElements: extractedElements,
            xml: xmlContent,
          });
        }
      } catch (error: any) {
        throw new BadRequestException('Invalid BPMN XML content');
      }

      const workflow = await this.prisma.workflow.findUnique({
        where: {
          id: newWorkflow.id,
        },
        include: {
          workflowVersion: {
            take: 1,
            orderBy: { version: 'desc' },
          },
          workflowEventMessage: true,
        },
      });

      return { newWorkflow: workflow };
    }

    return { newWorkflow };
  }

  async deleteWorkflow(workflowId: number) {
    let workflow = await this.prisma.workflow.findUniqueOrThrow({
      where: { id: workflowId },
    });

    if (!workflow.deletedAt) {
      // Soft delete first
      workflow = await this.prisma.workflow.update({
        where: { id: workflowId },
        data: { deletedAt: new Date() },
      });
      return { deletionType: 'soft', workflow };
    } else {
      const messages = await this.prisma.workflowEventMessage.findMany({
        where: { workflowId },
        select: { code: true },
      });
      const messageCodes = messages.map((m) => m.code);

      await this.prisma.$transaction(async (tx) => {
        await tx.workflowInstanceActivity.deleteMany({
          where: {
            workflowInstance: {
              workflowVersion: { workflowId },
            },
          },
        });

        await tx.workflowInstanceToken.deleteMany({
          where: {
            workflowInstance: {
              workflowVersion: { workflowId },
            },
          },
        });
        // get all workflow file IDs that need to be deleted
        const versionsWithFiles = await tx.workflowVersion.findMany({
          where: { workflowId },
          select: { workflowFileId: true },
        });

        const fileIds = versionsWithFiles
          .map((v) => v.workflowFileId)
          .filter((id): id is number => id !== null);

        await tx.workflowInstanceToken.deleteMany({
          where: {
            workflowInstance: {
              workflowVersion: { workflowId },
            },
          },
        });

        // Delete all related records
        await tx.workflowEventTimer.deleteMany({
          where: { workflowId },
        });

        await tx.workflowEventMessage.deleteMany({
          where: { workflowId },
        });

        await tx.workflowInstanceRef.deleteMany({
          where: {
            workflowInstance: {
              workflowVersion: { workflowId },
            },
          },
        });

        await tx.workflowInstanceStep.deleteMany({
          where: {
            workflowInstance: {
              workflowVersion: { workflowId },
            },
          },
        });

        await tx.workflowInstance.deleteMany({
          where: { workflowVersion: { workflowId } },
        });

        await tx.workflowVersionStep.deleteMany({
          where: { workflowVersion: { workflowId } },
        });

        await tx.workflowVersion.deleteMany({
          where: { workflowId },
        });

        if (fileIds.length > 0) {
          await tx.workflowFile.deleteMany({
            where: { id: { in: fileIds } },
          });
        }

        await tx.workflow.delete({
          where: { id: workflowId },
        });
      });

      return { deletionType: 'permanent', workflow, messageCodes };
    }
  }

  async updateWorkflow(params: {
    workflowId: number;
    data: UpdateWorkflow;
    updatedByUserId?: number;
  }) {
    const { workflowId, data: updateWorkflowDto, updatedByUserId } = params;
    const { workflowFileId, ...data } = updateWorkflowDto;

    const updateData: any = {
      ...data,
      updatedAt: new Date(),
    };

    const updatedWorklfow = await this.prisma.workflow.update({
      where: { id: Number(workflowId) },
      data: updateData,
      include: {
        workflowEventTimer: true,
        workflowEventMessage: true,
      },
    });

    const workflowMessageIds = updatedWorklfow.workflowEventMessage.map(
      (message) => message.id,
    );

    const workflowTimersIds = updatedWorklfow.workflowEventTimer.map(
      (timer) => timer.id,
    );

    //update workflow event messages
    await this.prisma.workflowEventMessage.updateMany({
      where: {
        id: { in: workflowMessageIds },
      },
      data: {
        active: updatedWorklfow.status === WorkflowStatus.ACTIVE ? true : false,
      },
    });

    //update workflow event timers
    await this.prisma.workflowEventTimer.updateMany({
      where: {
        id: { in: workflowTimersIds },
      },
      data: {
        active: updatedWorklfow.status === WorkflowStatus.ACTIVE ? true : false,
      },
    });

    return updatedWorklfow;
  }

  async restoreWorkflow(workflowId: number, updatedByUserId?: number) {
    const workflow = await this.prisma.workflow.update({
      where: { id: Number(workflowId) },
      data: {
        deletedAt: null,
        updatedAt: new Date(),
        updatedByUserId,
      },
    });

    return workflow;
  }
}
