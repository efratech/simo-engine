import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  WorkflowInstanceTokenStatus,
  IoType,
  WorkflowInstanceActivityStatus,
} from 'src/common/constants/workflow';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import { InstanceXmlService } from 'src/modules/workflow-instances/services/instance-xml.service';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class EndEventService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
    @Inject(forwardRef(() => InstanceXmlService))
    private readonly instanceXmlService: InstanceXmlService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async executeEndEvent(params: { token: WorkflowInstanceTokenWithInclude }) {
    const { token } = params;

    Logger.debug(
      `Executing ${token?.workflowInstanceStep?.workflowVersionStep.bpmnStepType} ${token?.workflowInstanceStep?.workflowVersionStep.bpmnStepId} (instance ${token.workflowInstanceId}, token ${token.id})`,
    );

    if ((token.workflowInstanceStep?.data as any)?.subProcessId) {
      return this.workflowStepService.exitStep({
        token,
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

    const updatedToken = await this.tokenService.updateToken({
      tokenId: token.id,
      data: {
        status: WorkflowInstanceTokenStatus.COMPLETED,
      },
    });

    await this.tokenService.checkInstanceCompletion({
      workflowInstanceId: token.workflowInstanceId,
    });

    await this.prisma.workflowInstanceActivity.create({
      data: {
        workflowInstanceId: token.workflowInstanceId,
        workflowInstanceStepId: token.workflowInstanceStepId!,
        workflowInstanceTokenId: token.id,
        status: WorkflowInstanceActivityStatus.COMPLETED,
        io: IoType.OUTPUT,
        data: {
          status:
            WorkflowInstanceActivityStatus[
              WorkflowInstanceActivityStatus.COMPLETED
            ].toLowerCase(),
        },
      },
    });

    await this.instanceXmlService.highlightStep({
      workflowInstanceId: token.workflowInstanceId,
      bpmnStepId: token.workflowInstanceStep?.workflowVersionStep.bpmnStepId!,
      token: updatedToken,
    });
  }
}
