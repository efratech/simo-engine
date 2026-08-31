import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  IoType,
  UserTaskGroupCode,
  WorkflowInstanceActivityStatus,
  WorkflowInstanceTokenStatus,
  WorkRequestType,
} from 'src/common/constants/workflow';
import { callMainApp, HttpMethod } from '../../../common/helpers/callMainApp';
import { resolveDynamicFields } from '../helpers/resolve-dynamic-fields';
import { WorkflowStepService } from './workflow-step.service';
import { ActionsService } from 'src/modules/workflow-definitions/services/actions.service';
import { replaceDynamicUrl } from '../helpers/replace-dynamic-url';

@Injectable()
export class UserTaskService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workflowAction: ActionsService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly workflowStepService: WorkflowStepService,
  ) {}

  async executeUserTask(params: { token: WorkflowInstanceTokenWithInclude }) {
    const { token } = params;

    if (!token.workflowInstanceStep) return;

    Logger.debug(
      `Executing ${token.workflowInstanceStep?.workflowVersionStep.bpmnStepType} ${token.workflowInstanceStep?.workflowVersionStep.bpmnStepId} (instance ${token.workflowInstanceId}, token ${token.id})`,
    );

    try {
      const { groupCode, actionFields, actionCode, reference } = (token
        ?.workflowInstanceStep?.data || {}) as any;

      if (!groupCode || !actionCode) {
        const missing = [
          ['groupCode', groupCode],
          ['actionCode', actionCode],
        ]
          .filter(([, v]) => !v)
          .map(([k]) => k)
          .join(', ');

        throw new Error(`Missing: ${missing}`);
      }

      let fields = {
        ...actionFields,
        ...reference,
      };

      // const activityInputData = (token?.workflowInstanceStep?.data ||
      //   {}) as any;

      const workRequestType = {
        [UserTaskGroupCode.Task]: WorkRequestType.Task,
        [UserTaskGroupCode.Approval]: WorkRequestType.Approval,
        [UserTaskGroupCode.Signature]: WorkRequestType.Signature,
      }[groupCode];

      const action = await this.workflowAction.getActionFields({
        groupCode,
        actionCode,
      });

      let actionUrl = action.actionUrl;
      const actionMethod = action.actionMethod;

      fields = await resolveDynamicFields(
        { prisma: this.prisma },
        { fields, token },
      );

      const resolvedActionFields = Object.fromEntries(
        Object.keys(actionFields).map((key) => [key, fields[key]]),
      );

      const resolvedReference = Object.fromEntries(
        Object.keys(reference).map((key) => [key, fields[key]]),
      );

      const stepData = (token?.workflowInstanceStep?.data || {}) as any;
      await this.prisma.workflowInstanceStep.update({
        where: { id: token.workflowInstanceStepId! },
        data: {
          data: {
            ...stepData,
            reference: resolvedReference,
            actionFields: resolvedActionFields,
            currentData: resolvedActionFields,
            // initialData: resolvedActionFields,
          },
        },
      });

      actionUrl = await replaceDynamicUrl({
        method: actionMethod,
        url: actionUrl,
        fields,
      });

      let body = null;
      if (fields.id) {
        delete fields.id;
      }

      if (['POST', 'PUT'].includes(actionMethod)) {
        body = {
          ...fields,
          workRequestType,
          workflowInstanceData: {
            stepId: token.workflowInstanceStepId,
            tokenId: token.id,
          },
          ...(action.actionProperties
            ? (action.actionProperties as object)
            : {}),
        };
      }

      const requestData = {
        url: actionUrl,
        method: actionMethod as HttpMethod,
        ...(body ? { body } : {}),
      };

      const response = await callMainApp(requestData);

      const workflowInstanceActivity =
        await this.prisma.workflowInstanceActivity.findFirst({
          where: {
            workflowInstanceId: token.workflowInstanceId,
            workflowInstanceStepId: token.workflowInstanceStepId!,
            workflowInstanceTokenId: token.id,
            io: IoType.INPUT,
          },
          orderBy: { createdAt: 'desc' },
        });

      await this.prisma.workflowInstanceActivity.update({
        where: { id: workflowInstanceActivity?.id || 0 },
        data: {
          data: {
            // ...activityInputData,
            ...(response?.ok && 'data' in response
              ? response.data
              : { error: (response as any)?.error }),
            status:
              WorkflowInstanceActivityStatus[
                response?.ok
                  ? WorkflowInstanceActivityStatus.COMPLETED
                  : WorkflowInstanceActivityStatus.FAILED
              ].toLowerCase(),
          },
        },
      });

      const outputData = response?.ok
        ? {
            ...('data' in response ? response.data : {}),
            status:
              WorkflowInstanceActivityStatus[
                WorkflowInstanceActivityStatus.COMPLETED
              ].toLowerCase(),
          }
        : {
            error: response?.error,
            status:
              WorkflowInstanceActivityStatus[
                WorkflowInstanceActivityStatus.FAILED
              ].toLowerCase(),
          };

      await this.workflowStepService.exitStep({
        token,
        data: {
          tokenStatus: response?.ok
            ? WorkflowInstanceTokenStatus.WAITING
            : WorkflowInstanceTokenStatus.FAILED,
          output: outputData,
        },
      });
    } catch (error: any) {
      Logger.error(
        `executeUserTask failed for token ${token.id}: ${error.message}`,
      );
      await this.workflowStepService.exitStep({
        token,
        data: {
          tokenStatus: WorkflowInstanceTokenStatus.FAILED,
          output: {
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
