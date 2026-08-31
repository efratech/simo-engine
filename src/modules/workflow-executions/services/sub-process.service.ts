import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import { WorkflowInstanceTokenStatus } from 'src/common/constants/workflow';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class SubProcessService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async executeSubProcess(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<void> {
    const { token } = params;
    const containerStep = token.workflowInstanceStep;

    Logger.debug(
      `Executing ${containerStep?.workflowVersionStep.bpmnStepType} ${containerStep?.workflowVersionStep.bpmnStepId} (instance ${token.workflowInstanceId}, token ${token.id})`,
    );

    await this.tokenService.updateToken({
      tokenId: token.id,
      data: { status: WorkflowInstanceTokenStatus.ACTIVE },
    });

    return this.startSubProcessBody({ token });
  }

  // Run the body of the sub-process
  private async startSubProcessBody(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<void> {
    const { token } = params;
    const containerStep = token.workflowInstanceStep;

    const bodyStartStepId = await this.getBodyStartStepId({
      workflowInstanceId: token.workflowInstanceId,
      subProcessStartEventId: (containerStep?.data as any)
        ?.subProcessStartEventId,
    });

    //an empty sub-process has nothing to wait for: move past the container
    if (!bodyStartStepId) {
      Logger.warn(
        `Sub-process ${containerStep?.workflowVersionStep?.bpmnStepId} has no body to execute, skipping it`,
      );

      return this.workflowStepService.exitStep({ token });
    }

    //no token passed: the inner start event mints the body's own token
    return this.workflowStepService.startStep({
      workflowInstanceStepId: bodyStartStepId,
    });
  }

  // The body reached its end event
  async exitSubProcessBody(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<void> {
    const { token } = params;
    const endEventStep = token.workflowInstanceStep;
    const subProcessId = (endEventStep?.data as any)?.subProcessId;

    const containerStep = await this.getContainerStep({
      workflowInstanceId: token.workflowInstanceId,
      subProcessId,
    });

    if (!containerStep) {
      Logger.warn(
        `Sub-process ${subProcessId} not found for end event ${endEventStep?.workflowVersionStep?.bpmnStepId}`,
      );
      return;
    }

    await this.tokenService.updateToken({
      tokenId: token.id,
      data: { status: WorkflowInstanceTokenStatus.COMPLETED },
    });

    const parentToken = await this.findParkedParent({
      workflowInstanceId: token.workflowInstanceId,
      containerStepId: containerStep.id,
    });

    if (!parentToken) {
      Logger.warn(
        `No parked token found on sub-process ${subProcessId}, nothing to resume`,
      );
      return;
    }

    Logger.debug(
      `Sub-process ${subProcessId} finished, resuming token ${parentToken.id} (instance ${token.workflowInstanceId})`,
    );

    return this.workflowStepService.exitStep({
      token: parentToken,
      data: {
        tokenStatus: WorkflowInstanceTokenStatus.MOVING,
        output: {
          status:
            WorkflowInstanceTokenStatus[
              WorkflowInstanceTokenStatus.COMPLETED
            ].toLowerCase(),
        },
      },
    });
  }

  private async getBodyStartStepId(params: {
    workflowInstanceId: number;
    subProcessStartEventId?: string;
  }): Promise<number | null> {
    const { workflowInstanceId, subProcessStartEventId } = params;

    if (!subProcessStartEventId) return null;

    const innerStartStep = await this.prisma.workflowInstanceStep.findFirst({
      where: {
        workflowInstanceId,
        workflowVersionStep: { bpmnStepId: subProcessStartEventId },
      },
      select: { id: true },
    });

    return innerStartStep?.id ?? null;
  }

  //the container step a sub-process element belongs to
  private async getContainerStep(params: {
    workflowInstanceId: number;
    subProcessId: string;
  }) {
    const { workflowInstanceId, subProcessId } = params;

    if (!subProcessId) return null;

    return this.prisma.workflowInstanceStep.findFirst({
      where: {
        workflowInstanceId,
        workflowVersionStep: { bpmnStepId: subProcessId },
      },
    });
  }

  private async findParkedParent(params: {
    workflowInstanceId: number;
    containerStepId: number;
  }): Promise<WorkflowInstanceTokenWithInclude | null> {
    const { workflowInstanceId, containerStepId } = params;

    //a token sitting ACTIVE on a container step is a parent waiting for its body
    return this.prisma.workflowInstanceToken.findFirst({
      where: {
        workflowInstanceId,
        workflowInstanceStepId: containerStepId,
        status: WorkflowInstanceTokenStatus.ACTIVE,
      },
      include: {
        workflowInstance: true,
        workflowInstanceStep: {
          include: { workflowVersionStep: true },
        },
      },
    }) as unknown as Promise<WorkflowInstanceTokenWithInclude | null>;
  }
}
