import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  WorkflowInstanceActivityStatus,
  WorkflowInstanceTokenStatus,
} from 'src/common/constants/workflow';
import { evaluateCondition } from '../helpers/evaluate-condition';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowStepService } from './workflow-step.service';

@Injectable()
export class ExclusiveGatewayService {
  private readonly logger = new Logger(ExclusiveGatewayService.name);

  constructor(
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
    private readonly prisma: PrismaService,
  ) {}

  async executeExclusiveGateway(params: {
    token: WorkflowInstanceTokenWithInclude;
  }) {
    const { token } = params;

    Logger.debug(
      `Executing ${token.workflowInstanceStep?.workflowVersionStep.bpmnStepType} ${token?.workflowInstanceStep?.workflowVersionStep?.bpmnStepId} (instance ${token.workflowInstanceId}, token ${token.id})`,
    );

    let targetFlows: string[] = [];
    let evaluationError: string | null = null;

    const outgoingFlows =
      (token.workflowInstanceStep?.data as any)?.outgoing || [];
    const defaultFlow =
      outgoingFlows.find((f: any) => f.default === true)?.id ||
      (token.workflowInstanceStep?.data as any)?.defaultFlow;

    try {
      for (const flow of outgoingFlows) {
        if (targetFlows.length > 0) break;

        if (flow.condition) {
          try {
            const conditionResult = await evaluateCondition(
              { prisma: this.prisma },
              { condition: flow.condition, token },
            );

            if (conditionResult && targetFlows.length === 0) {
              targetFlows.push(flow.id);
            }
          } catch (error: any) {
            evaluationError = `Failed to evaluate condition for flow ${flow.id}: ${error.message}`;
            throw error;
          }
        }
      }

      if (targetFlows.length === 0 && defaultFlow) {
        targetFlows.push(defaultFlow);
      }

      if (targetFlows.length === 0 && !defaultFlow) {
        await this.workflowStepService.exitStep({
          token,
          data: {
            tokenStatus: WorkflowInstanceTokenStatus.FAILED,
            allFlowsSkipped: true,
            output: {
              targetFlows,
              message: 'No flows taken, no default flow defined',
            },
          },
        });
      } else {
        return this.workflowStepService.exitStep({
          token,
          data: {
            output: {
              targetFlows,
              message: 'Flows evaluated successfully',
              status:
                WorkflowInstanceActivityStatus[
                  WorkflowInstanceActivityStatus.COMPLETED
                ].toLowerCase(),
            },
          },
        });
      }
    } catch (error: any) {
      const errorMessage =
        evaluationError ||
        `Error evaluating gateway conditions: ${error.message}`;
      this.logger.error(
        ` ExclusiveGateway failed for token ${token.id}: ${errorMessage}`,
      );

      await this.workflowStepService.exitStep({
        token,
        data: {
          tokenStatus: WorkflowInstanceTokenStatus.FAILED,
          output: {
            targetFlows,
            message: errorMessage,
            error: error.message,
            status:
              WorkflowInstanceActivityStatus[
                WorkflowInstanceActivityStatus.FAILED
              ].toLowerCase(),
          },
        },
      });
    }
  }
}
