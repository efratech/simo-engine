import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceToken } from '@prisma/client';
import {
  WorkflowInstanceTokenStatus,
  WorkflowInstanceStatus,
} from 'src/common/constants/workflow';

@Injectable()
export class InstanceTokensService {
  constructor(private readonly prisma: PrismaService) {}

  async generateToken(params: {
    workflowInstanceId: number;
    workflowInstanceStepId?: number;
    code?: string;
    createdAt?: Date;
    updatedAt?: Date;
  }): Promise<any> {
    const {
      workflowInstanceId,
      workflowInstanceStepId,
      code,
      createdAt,
      updatedAt,
    } = params;

    return this.prisma.workflowInstanceToken.create({
      data: {
        workflowInstanceId,
        workflowInstanceStepId,
        status: WorkflowInstanceTokenStatus.ACTIVE,
        code,
        createdAt,
        updatedAt,
      },
      include: {
        workflowInstance: true,
        workflowInstanceStep: {
          include: {
            workflowVersionStep: true,
          },
        },
      },
    });
  }

  async updateToken(params: {
    tokenId: number;
    data: Partial<WorkflowInstanceToken>;
  }) {
    const { tokenId, data } = params;

    return this.prisma.workflowInstanceToken.update({
      where: { id: tokenId },
      //@ts-ignore
      data,
      include: {
        workflowInstance: true,
        workflowInstanceStep: {
          include: {
            workflowVersionStep: true,
          },
        },
      },
    });
  }

  async deleteToken(params: { tokenId: number }) {
    const { tokenId } = params;

    return this.prisma.workflowInstanceToken.delete({
      where: { id: tokenId },
    });
  }

  async findTokenAtStep(params: {
    workflowInstanceStepId: number;
    tokenId: number;
  }) {
    const { workflowInstanceStepId, tokenId } = params;

    return this.prisma.workflowInstanceToken.findFirst({
      where: {
        workflowInstanceStepId,
        id: tokenId,
        status: {
          in: [
            WorkflowInstanceTokenStatus.ACTIVE,
            WorkflowInstanceTokenStatus.WAITING,
          ],
        },
      },
      include: {
        workflowInstance: true,
        workflowInstanceStep: {
          include: {
            workflowVersionStep: true,
          },
        },
      },
    });
  }

  async findFailedTokenAtStep(params: { workflowInstanceStepId: number }) {
    const { workflowInstanceStepId } = params;

    return this.prisma.workflowInstanceToken.findFirst({
      where: {
        workflowInstanceStepId,
        status: WorkflowInstanceTokenStatus.FAILED,
      },
    });
  }

  async findActiveTokens(workflowInstanceId: number) {
    return this.prisma.workflowInstanceToken.findMany({
      where: {
        workflowInstanceId,
        status: {
          notIn: [WorkflowInstanceTokenStatus.COMPLETED],
        },
      },
    });
  }

  async checkInstanceCompletion(params: {
    workflowInstanceId: number;
  }): Promise<void> {
    const { workflowInstanceId } = params;

    const tokens = await this.prisma.workflowInstanceToken.findMany({
      where: {
        workflowInstanceId,
        status: {
          not: WorkflowInstanceTokenStatus.COMPLETED,
        },
      },
    });

    if (tokens.length === 0) {
      const workflowInstance = await this.prisma.workflowInstance.findUnique({
        where: { id: workflowInstanceId },
        select: { data: true },
      });

      const updatedExecutions = [
        ...((workflowInstance?.data as any)?.executions || []),
      ];
      if (updatedExecutions.length > 0) {
        updatedExecutions[updatedExecutions.length - 1].endDate =
          new Date().toISOString();
      }

      await this.prisma.workflowInstance.update({
        where: { id: workflowInstanceId },
        data: {
          status: WorkflowInstanceStatus.COMPLETED,
          currentStepId: null,
          data: {
            executions: updatedExecutions,
          },
        },
      });
    }
  }
}
