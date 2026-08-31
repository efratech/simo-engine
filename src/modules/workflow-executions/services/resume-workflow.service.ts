import {
  forwardRef,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowStepService } from 'src/modules/workflow-executions/services/workflow-step.service';
import { WorkflowExecutionsService } from 'src/modules/workflow-executions/services/workflow-controller.service';
import {
  WorkflowStatus,
  WorkflowInstanceTokenStatus,
} from 'src/common/constants/workflow';
import { WorkflowInstanceStatus } from 'src/common/constants/workflow';
import { catchError, firstValueFrom } from 'rxjs';
import { HttpService } from '@nestjs/axios';
import { checkAppConnection } from 'src/common/helpers/checkAppConnection';

@Injectable()
export class ResumeWorkflowService implements OnModuleInit {
  private readonly logger = new Logger(ResumeWorkflowService.name);
  private readonly APP_HOST = process.env.APP_HOST;

  private connection: boolean;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly stepService: WorkflowStepService,
    @Inject(forwardRef(() => WorkflowExecutionsService))
    private readonly executionService: WorkflowExecutionsService,
    private readonly httpService: HttpService,
  ) {}

  async onModuleInit() {
    await this.resumeOnStart();
  }

  async resumeOnDatabaseError() {
    try {
      await this.checkConnection();
      await this.checkDatabaseConnection();
      // this.logger.log('Workflow resume service initialized successfully');
    } catch (error: any) {
      this.logger.error(`Failed to initialize Workflow resume service`);
      throw error;
    }
  }

  private async resumeOnStart() {
    try {
      await this.checkConnection();
      await this.resumeController();
      // this.logger.log('Workflow resume service initialized successfully');
    } catch (error: any) {
      this.logger.error(
        `Failed to initialize Workflow resume service on start`,
      );
      // throw error;
    }
  }

  private async checkDatabaseConnection(): Promise<void> {
    const testDatabaseConnection = async () => {
      const result = await this.prisma.$queryRaw`SELECT 1`
        .then(() => ({ success: true, error: null }))
        .catch((error) => ({ success: false, error }));

      if (!result.success) {
        this.logger.warn(`Database connection failed: ${result.error.message}`);
        return false;
      }
      return true;
    };

    // Check initial connection
    const isConnected = await testDatabaseConnection();
    if (!isConnected) {
      // Attempt to reconnect
      this.logger.warn('Database connection failed. Trying to reconnect...');

      const reconnectResult = await this.prisma
        .$connect()
        .then(async () => {
          const testAfterReconnect = await testDatabaseConnection();
          if (!testAfterReconnect) {
            return {
              reconnected: false,
              error: new Error('Reconnection failed'),
            };
          }
          return { reconnected: true, error: null };
        })
        .catch((error) => ({ reconnected: false, error }));

      // connection is not ok, set connection to false
      if (!reconnectResult.reconnected) {
        this.logger.warn(
          `Reconnection failed: ${reconnectResult.error.message}`,
        );
        this.connection = false;
        throw reconnectResult.error;
      }

      if (reconnectResult.reconnected) {
        this.logger.log('Database connection re-established successfully');
        await this.resumeController();
      }
    }

    if (isConnected) {
      // If connection was previously down, resume controller
      if (this.connection === false) {
        await this.resumeController();
        this.connection = true;
      }
    }
  }

  public async checkConnection(): Promise<void> {
    try {
      await checkAppConnection();
    } catch (error: any) {
      this.logger.error(`Connection to ${this.APP_HOST} failed`);
      throw error;
    }
  }

  private async resumeController() {
    try {
      // find all tokens that are in FAILED or MOVING status
      const tokens = await this.prisma.workflowInstanceToken.findMany({
        where: {
          status: {
            in: [
              WorkflowInstanceTokenStatus.FAILED,
              WorkflowInstanceTokenStatus.MOVING,
            ],
          },
          workflowInstanceStepId: { not: null },
          workflowInstance: {
            workflowVersion: {
              workflow: {
                status: WorkflowStatus.ACTIVE,
                deletedAt: null,
              },
            },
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

      if (tokens.length === 0) return;

      Logger.debug(
        `Found ${tokens.length} tokens to resume: ${tokens
          .map(
            (t) =>
              `${t.workflowInstanceStep?.workflowVersionStep?.bpmnStepName} (${t.workflowInstanceStep?.workflowVersionStep?.bpmnStepId})`,
          )
          .join(', ')}`,
      );

      // FAILED tokens retry their step (re-dispatch via startStep). MOVING
      // tokens have already finished their step and only need routing → hand
      // them straight to the controller instead of re-running the step.
      const failedTokens = tokens.filter(
        (t) => t.status === WorkflowInstanceTokenStatus.FAILED,
      );
      const movingTokens = tokens.filter(
        (t) => t.status === WorkflowInstanceTokenStatus.MOVING,
      );

      await this.prisma.workflowInstanceToken.updateMany({
        where: { id: { in: failedTokens.map((t) => t.id) } },
        data: { status: WorkflowInstanceTokenStatus.ACTIVE },
      });

      await this.prisma.workflowInstance.updateMany({
        where: {
          id: { in: tokens.map((t) => t.workflowInstanceId) },
        },
        data: { status: WorkflowInstanceStatus.RUNNING },
      });

      await Promise.all([
        ...failedTokens.map((token) =>
          this.stepService.startStep({
            workflowInstanceStepId: token.workflowInstanceStepId!,
            token,
          }),
        ),
        ...movingTokens.map((token) =>
          this.executionService.workflowController({
            token,
            workflowInstance: token.workflowInstance,
          }),
        ),
      ]);
    } catch (error: any) {
      this.logger.error('Error in ResumeController:', error.message);
      throw error;
    }
  }
}
