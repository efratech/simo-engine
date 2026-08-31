import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class StartNextStepsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async startNextSteps(params: {
    targetFlows: string[];
    token: WorkflowInstanceTokenWithInclude;
    eventPayloadData?: any;
  }): Promise<void> {
    const { token, eventPayloadData, targetFlows } = params;

    if (targetFlows && targetFlows.length > 0) {
      let flowsProcessed = 0;

      for (const outgoingFlow of targetFlows) {
        const nextSteps = await this.prisma.workflowInstanceStep.findMany({
          where: {
            workflowInstanceId: token?.workflowInstanceId,
            data: {
              path: ['incoming'],
              array_contains: outgoingFlow,
            },
          },
        });

        for (const nextStep of nextSteps) {
          let activeToken = token;

          if (flowsProcessed > 0) {
            activeToken = await this.tokenService.generateToken({
              workflowInstanceId: token.workflowInstanceId,
              workflowInstanceStepId: nextStep.id,
              code: token.code,
              createdAt: token.createdAt,
            });
          }

          this.workflowStepService.startStep({
            token: activeToken,
            workflowInstanceStepId: nextStep.id,
            data: { input: eventPayloadData, incomingFlow: outgoingFlow },
          });

          flowsProcessed++;
        }
      }
    }
  }
}
