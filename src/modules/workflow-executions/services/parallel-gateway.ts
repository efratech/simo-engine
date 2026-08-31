import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  IoType,
  WorkflowInstanceTokenStatus,
} from 'src/common/constants/workflow';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowStepService } from './workflow-step.service';
import { InstanceTokensService } from 'src/modules/workflow-instances/services/instance-tokens.service';

@Injectable()
export class ParallelGatewayService {
  constructor(
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => InstanceTokensService))
    private readonly tokenService: InstanceTokensService,
  ) {}

  async executeParallelGateway(params: {
    token: WorkflowInstanceTokenWithInclude;
  }) {
    const { token } = params;

    const stepData = token.workflowInstanceStep?.data as any;
    const incoming: string[] = stepData?.incoming || [];

    Logger.debug(
      `Executing parallelGateway ${token?.workflowInstanceStep?.workflowVersionStep?.bpmnStepId} (instance ${token.workflowInstanceId}, token ${token.id}) — incoming: ${incoming.length}`,
    );

    // Split: mark current token COMPLETED, exit via a new token
    if (incoming.length <= 1) {
      //a split starts every outgoing flow, so naming them says which branches
      //this token actually fanned out into
      const outgoing: string[] = stepData?.outgoing || [];
      const startedFlows = outgoing.length ? `: ${outgoing.join(', ')}` : '';

      await this.tokenService.updateToken({
        tokenId: token.id,
        data: { status: WorkflowInstanceTokenStatus.COMPLETED },
      });

      return this.exitWithNewToken({
        token,
        status: 'completed',
        message: `Split — outgoing flows started${startedFlows}`,
      });
    }

    // Join: count COMPLETED tokens at this step with the same code
    const arrivedCount = await this.registerJoinArrival({ token });

    // Not all incoming flows have arrived yet —> this token stays parked
    if (arrivedCount < incoming.length) {
      const inputActivity =
        await this.prisma.workflowInstanceActivity.findFirst({
          where: {
            workflowInstanceStepId: token.workflowInstanceStepId!,
            workflowInstanceTokenId: token.id,
            io: IoType.INPUT,
          },
          orderBy: { createdAt: 'desc' },
        });

      if (inputActivity) {
        //startStep recorded which flow delivered this token
        const incomingFlow = (inputActivity.data as any)?.incomingFlow;
        const via = incomingFlow ? `arrived via ${incomingFlow} — ` : '';

        await this.prisma.workflowInstanceActivity.update({
          where: { id: inputActivity.id },
          data: {
            data: {
              ...(inputActivity.data as object),
              status: 'waiting',
              message: `Join: ${via}waiting for all incoming flows (${arrivedCount}/${incoming.length} arrived)`,
            },
          },
        });
      }

      return;
    }

    // All incoming flows arrived —> exit via a new token
    return this.exitWithNewToken({
      token,
      status: 'completed',
      message: `Join: all incoming flows arrived (${incoming.length}/${incoming.length})`,
    });
  }

  //Mark this token as arrived and report how many have arrived
  private async registerJoinArrival(params: {
    token: WorkflowInstanceTokenWithInclude;
  }): Promise<number> {
    const { token } = params;
    // send lock key as a bind parameter
    const lockKey = `join:${token.workflowInstanceStepId}:${token.code}`;

    return this.prisma.$transaction(async (tx) => {
      //https://pgpedia.info/p/pg_advisory_xact_lock.html
      //queue up: the other branch of this same join waits here until commit
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}::text)::bigint)`;

      await tx.workflowInstanceToken.update({
        where: { id: token.id },
        data: { status: WorkflowInstanceTokenStatus.COMPLETED },
      });

      return tx.workflowInstanceToken.count({
        where: {
          workflowInstanceStepId: token.workflowInstanceStepId!,
          code: token.code,
          status: WorkflowInstanceTokenStatus.COMPLETED,
        },
      });
    });
  }

  private async exitWithNewToken({
    token,
    message,
    status,
  }: {
    token: WorkflowInstanceTokenWithInclude;
    message: string;
    status: string;
  }): Promise<void> {
    const newToken = await this.tokenService.generateToken({
      workflowInstanceId: token.workflowInstanceId,
      workflowInstanceStepId: token.workflowInstanceStepId!,
      code: token.code,
      createdAt: token.createdAt,
    });

    return this.workflowStepService.exitStep({
      token: newToken,
      data: {
        output: {
          message,
          status,
        },
      },
    });
  }
}
