import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import { WorkflowInstanceStepWithInclude } from 'src/common/types/workflow.types';
import {
  IoType,
  WorkflowInstanceTokenStatus,
  WorkflowInstanceActivityStatus,
  WorkflowInstanceStatus,
} from 'src/common/constants/workflow';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import { v4 as uuidv4 } from 'uuid';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class StartEventService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async executeStartEvent(params: {
    eventPayloadData?: JSON;
    step: WorkflowInstanceStepWithInclude;
  }) {
    const { eventPayloadData, step } = params;

    let token: WorkflowInstanceTokenWithInclude;
    const tokenCode = uuidv4().split('-')[0];

    const isSubProcessStart = !!(step.data as any)?.subProcessId;

    const lastActivityInput = isSubProcessStart
      ? null
      : await this.prisma.workflowInstanceActivity.findFirst({
          where: {
            workflowInstanceStepId: step.id,
            io: IoType.INPUT,
            NOT: { data: { equals: {} } },
          },
          orderBy: { createdAt: 'desc' },
        });

    const lastValidInput = lastActivityInput?.data;
    const input = (eventPayloadData || lastValidInput || {}) as Record<
      string,
      any
    >;

    token = await this.tokenService.generateToken({
      workflowInstanceStepId: step.id,
      workflowInstanceId: step?.workflowInstanceId,
      code: tokenCode,
    });

    // logged after the token is minted so the line carries the id like the rest
    Logger.debug(
      `Executing ${step?.workflowVersionStep.bpmnStepType} ${step.workflowVersionStep.bpmnStepId} (instance ${token.workflowInstanceId}, token ${token.id})`,
    );

    //only the workflow's own start event reports the instance it opened
    const workflowInstance = isSubProcessStart
      ? undefined
      : await this.prisma.workflowInstance.findUnique({
          where: { id: token.workflowInstanceId },
          omit: { xmlContent: true },
          include: {
            workflowVersion: true,
            workflowInstanceToken: true,
          },
        });

    await this.prisma.workflowInstanceActivity.create({
      data: {
        workflowInstanceId: token.workflowInstanceId,
        workflowInstanceStepId: step.id,
        workflowInstanceTokenId: token.id,
        status: WorkflowInstanceActivityStatus.COMPLETED,
        io: IoType.INPUT,
        data: {
          ...input,
          status:
            WorkflowInstanceActivityStatus[
              WorkflowInstanceActivityStatus.COMPLETED
            ].toLowerCase(),
        },
      },
    });

    try {
      if (!isSubProcessStart) {
        await this.prisma.workflowInstance.update({
          where: { id: step?.workflowInstanceId },
          data: { status: WorkflowInstanceStatus.RUNNING },
        });
      }

      this.workflowStepService.exitStep({
        token,
        data: {
          tokenStatus: WorkflowInstanceTokenStatus.MOVING,
          output: {
            ...(workflowInstance && { workflowInstance }),
            status:
              WorkflowInstanceTokenStatus[
                WorkflowInstanceTokenStatus.COMPLETED
              ].toLowerCase(),
          },
        },
      });
    } catch (error: any) {
      Logger.error(
        `Failed to execute start event: ${(error as Error).message}`,
      );

      this.workflowStepService.exitStep({
        token,
        data: {
          tokenStatus: WorkflowInstanceTokenStatus.FAILED,
          output: {
            error: (error as Error).message,
            status:
              WorkflowInstanceTokenStatus[
                WorkflowInstanceTokenStatus.FAILED
              ].toLowerCase(),
          },
        },
      });
    }
  }
}
