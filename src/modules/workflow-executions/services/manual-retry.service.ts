import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  WorkflowInstanceTokenStatus,
  WorkflowInstanceStatus,
  BpmnStepType,
} from 'src/common/constants/workflow';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class ManualRetryService {
  private readonly logger = new Logger(ManualRetryService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async handleManualRetry(params: {
    workflowInstanceId: number;
    workflowInstanceStepId: number;
    workflowInstanceTokenId: number;
  }) {
    const {
      workflowInstanceStepId,
      workflowInstanceTokenId,
      workflowInstanceId,
    } = params;

    const step = await this.prisma.workflowInstanceStep.findUnique({
      where: { id: workflowInstanceStepId },
      include: { workflowVersionStep: true },
    });

    if (!step) {
      this.logger.error(
        ` No step found during manual retry for step ${workflowInstanceStepId}`,
      );
      throw new Error('No step found for manual retry');
    }

    this.logger.log(
      `Trigger manual retry for step with : [type: ${(step as any).workflowVersionStep.bpmnStepType}]`,
    );

    const token = await this.prisma.workflowInstanceToken.findUnique({
      where: {
        id: workflowInstanceTokenId,
        status: WorkflowInstanceTokenStatus.FAILED,
      },
      include: {
        workflowInstanceStep: {
          include: { workflowVersionStep: true },
        },
      },
    });

    if (!token) {
      this.logger.error(
        ` No token found during manual retry for step ${step?.workflowVersionStep.bpmnStepType}`,
      );
      throw new Error('No token found for manual retry');
    }

    if (token.workflowInstanceStepId !== step.id) {
      this.logger.error(
        `Manual retry rejected: token ${token.id} is not at step ${step.id}`,
      );
      throw new Error('Cannot retry a step the token is not stopped at');
    }

    if (step.workflowVersionStep.bpmnStepType === BpmnStepType.START_EVENT) {
      this.logger.error(
        `Manual retry rejected: step ${step.id} is a start event`,
      );
      throw new Error('Cannot retry a start event');
    }

    const workflowInstance = await this.prisma.workflowInstance.findUnique({
      where: { id: workflowInstanceId },
    });

    await this.tokenService.updateToken({
      tokenId: token.id,
      data: { status: WorkflowInstanceTokenStatus.ACTIVE },
    });

    if (workflowInstance?.status === WorkflowInstanceStatus.FAILED) {
      await this.prisma.workflowInstance.update({
        where: { id: workflowInstanceId },
        data: { status: WorkflowInstanceStatus.RUNNING },
      });
    }

    await this.workflowStepService.startStep({
      token,
      workflowInstanceStepId: step?.id,
    });

    return { message: 'Manual retry triggered successfully' };
  }
}
