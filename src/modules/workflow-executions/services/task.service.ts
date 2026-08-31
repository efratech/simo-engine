import { forwardRef, Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowInstanceTokenWithInclude } from 'src/common/types/workflow.types';
import {
  WorkflowInstanceTokenStatus,
  WorkflowInstanceActivityStatus,
  IoType,
} from 'src/common/constants/workflow';
import { ActionsService } from 'src/modules/workflow-definitions/services/actions.service';
import { callMainApp, HttpMethod } from '../../../common/helpers/callMainApp';
import { replaceDynamicUrl } from '../helpers/replace-dynamic-url';
import { resolveDynamicFields } from '../helpers/resolve-dynamic-fields';
import { WorkflowStepService } from './workflow-step.service';
import { ActionCode } from 'src/common/constants/workflow';

@Injectable()
export class TaskService {
  private readonly logger = new Logger(TaskService.name);

  constructor(
    private readonly workflowAction: ActionsService,
    @Inject(forwardRef(() => WorkflowStepService))
    private readonly worklfowStepService: WorkflowStepService,
    private readonly prisma: PrismaService,
  ) {}

  async executeTask(params: { token: WorkflowInstanceTokenWithInclude }) {
    const { token } = params;

    Logger.debug(
      `Executing ${token.workflowInstanceStep?.workflowVersionStep.bpmnStepType} ${token.workflowInstanceStep?.workflowVersionStep.bpmnStepId} (instance ${token.workflowInstanceId}, token ${token.id})`,
    );

    try {
      const { groupCode, actionFields, actionCode } = (token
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
      let fields = actionFields;

      if (actionCode === ActionCode.LINK_REF) {
        fields = {
          ...fields,
          workflowInstanceId: token.workflowInstanceId,
        };
      }

      const action = await this.workflowAction.getActionFields({
        groupCode,
        actionCode,
      });

      let actionUrl = action.actionUrl;
      const actionMethod = action.actionMethod;
      const groupName = action.groupName;

      fields = await resolveDynamicFields(
        { prisma: this.prisma },
        { fields, token },
      );

      const resolvedActionFields = Object.fromEntries(
        Object.keys(actionFields).map((key) => [key, fields[key]]),
      );

      // Save the resolved request fields onto this execution INPUT activity —
      // the instance step keeps the unresolved template. The INPUT is where the
      // values actually sent are shown and the OUTPUT carries only the response.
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
        await this.prisma.workflowInstanceActivity.update({
          where: { id: inputActivity.id },
          data: {
            data: {
              ...((inputActivity.data as object) ?? {}),
              actionFields: resolvedActionFields,
            },
          },
        });
      }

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

      const outputData = response.ok
        ? (() => {
            if (!groupName) return response.data;

            const existingKey = Object.keys(response.data || {}).find(
              (key) => key.toLowerCase() === groupName.toLowerCase(),
            );

            return existingKey
              ? response.data
              : { [groupName.toLowerCase()]: response.data };
          })()
        : {
            error: response.error,
            status:
              WorkflowInstanceActivityStatus[
                WorkflowInstanceActivityStatus.FAILED
              ].toLowerCase(),
          };

      await this.worklfowStepService.exitStep({
        token,
        data: {
          ...(response.ok === false && {
            tokenStatus: WorkflowInstanceTokenStatus.FAILED,
          }),
          output: {
            ...outputData,
            status:
              WorkflowInstanceActivityStatus[
                response.ok
                  ? WorkflowInstanceActivityStatus.COMPLETED
                  : WorkflowInstanceActivityStatus.FAILED
              ].toLowerCase(),
          },
        },
      });
    } catch (error: any) {
      this.logger.error(
        ` executeTask failed for token ${token.id}: ${error.message}`,
      );
      await this.worklfowStepService.exitStep({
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
