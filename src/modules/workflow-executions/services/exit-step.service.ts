import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  WorkflowInstanceTokenStatus,
  TokenToActivityStatus,
  IoType,
} from 'src/common/constants/workflow';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import { WorkflowExecutionsService } from 'src/modules/workflow-executions/services/workflow-controller.service';
import { InstanceXmlService } from 'src/modules/workflow-instances/services/instance-xml.service';

@Injectable()
export class ExitStepService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
    @Inject(forwardRef(() => WorkflowExecutionsService))
    private readonly executionService: WorkflowExecutionsService,
    @Inject(forwardRef(() => InstanceXmlService))
    private readonly instanceXmlService: InstanceXmlService,
  ) {}

  async exitStep(params: {
    token: WorkflowInstanceTokenWithInclude;
    data?: {
      tokenStatus?: number;
      output?: any;
      allFlowsSkipped?: boolean;
    };
  }) {
    const { data } = params;
    let { token } = params;

    const tokenStatus = data?.tokenStatus || WorkflowInstanceTokenStatus.MOVING;
    const workflowInstanceActivityStatus = TokenToActivityStatus[tokenStatus];

    token = await this.tokenService.updateToken({
      tokenId: params.token.id,
      data: { status: tokenStatus },
    });

    if (
      workflowInstanceActivityStatus &&
      tokenStatus !== WorkflowInstanceTokenStatus.WAITING
    ) {
      await this.prisma.workflowInstanceActivity.create({
        data: {
          workflowInstanceId: token.workflowInstanceId,
          workflowInstanceStepId: token.workflowInstanceStepId!,
          workflowInstanceTokenId: token.id,
          status: workflowInstanceActivityStatus,
          io: IoType.OUTPUT,
          data: { ...data?.output },
        },
      });
    }

    await this.instanceXmlService.highlightStep({
      workflowInstanceId: token.workflowInstanceId,
      bpmnStepId: token?.workflowInstanceStep?.workflowVersionStep?.bpmnStepId!,
      token,
    });

    if (data?.allFlowsSkipped) {
      return;
    }

    return this.executionService.workflowController({
      token,
      workflowInstance: token.workflowInstance,
    });
  }
}
