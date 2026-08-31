import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  WorkflowStatus,
  WorkflowInstanceStatus,
} from 'src/common/constants/workflow';
import { Action } from '../types/action.types';
import { callMainApp } from 'src/common/helpers/callMainApp';

@Injectable()
export class ActionsService {
  constructor(private readonly prisma: PrismaService) {}

  private async formatGroupName(groupName: string) {
    if (!groupName) return groupName;

    const words = groupName.trim().split(/\s+/);

    if (words.length === 1) {
      return words[0].toLowerCase();
    }

    return words
      .map((word, i) =>
        i === 0
          ? word.toLowerCase()
          : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
      )
      .join('');
  }

  async getActionFields({
    groupCode,
    actionCode,
  }: {
    groupCode: string;
    actionCode: string;
  }) {
    const action = await this.prisma.workflowAction.findFirst({
      where: {
        code: actionCode,
        workflowGroupCode: groupCode,
      },
      include: {
        workflowGroup: true,
      },
    });

    if (!action) {
      throw new HttpException(
        `Action with code ${actionCode} not found in group ${groupCode}`,
        HttpStatus.NOT_FOUND,
      );
    }

    return {
      actionUrl: action.actionUrl,
      actionMethod: action.actionMethod,
      actionProperties: action.actionProperties,
      fieldsUrl: action.fieldsUrl,
      fieldsMethod: action.fieldsMethod,
      fieldsProperties: action.fieldsProperties,
      groupName: await this.formatGroupName(action?.workflowGroup?.name ?? ''),
    };
  }

  // async syncActions(params: {
  //   workflowActions: Action[];
  //   workflowGroupCode: string;
  // }) {
  //   const { workflowActions, workflowGroupCode } = params;

  //   await this.prisma.$transaction(
  //     workflowActions.map((action) =>
  //       this.prisma.workflowAction.upsert({
  //         where: { code: action.code },
  //         create: { ...action, workflowGroupCode },
  //         update: { ...action, workflowGroupCode },
  //       }),
  //     ),
  //   );

  //   const sourceMap = new Map<string | null, string[]>();

  //   for (const action of workflowActions) {
  //     const source = action.source ?? null;
  //     const codes = sourceMap.get(source) || [];
  //     codes.push(action.code);
  //     sourceMap.set(source, codes);
  //   }

  //   if (workflowActions.length === 0) {
  //     const existingActions = await this.prisma.workflowAction.findMany({
  //       where: { workflowGroupCode },
  //       select: { source: true },
  //       distinct: ['source'],
  //     });
  //     for (const { source } of existingActions) {
  //       sourceMap.set(source ?? null, []);
  //     }
  //   }

  //   const sourceEntries = [...sourceMap.entries()];

  //   const obsoleteActions = await this.prisma.workflowAction.findMany({
  //     where: {
  //       workflowGroupCode,
  //       OR: sourceEntries.map(([source, codes]) => ({
  //         source,
  //         ...(codes.length > 0 && { code: { notIn: codes } }),
  //       })),
  //     },
  //     select: { id: true, code: true },
  //   });

  //   if (obsoleteActions.length > 0) {
  //     const obsoleteCodes = obsoleteActions.map((a) => a.code);

  //     const stepsUsingObsoleteActions =
  //       await this.prisma.workflowVersionStep.findMany({
  //         where: {
  //           OR: obsoleteCodes.map((code) => ({
  //             data: { path: ['actionCode'], equals: code },
  //           })),
  //         },
  //         select: {
  //           data: true,
  //           workflowVersion: {
  //             select: {
  //               workflowId: true,
  //               workflowInstance: {
  //                 where: {
  //                   status: { notIn: [WorkflowInstanceStatus.COMPLETED] },
  //                 },
  //                 select: { id: true },
  //               },
  //             },
  //           },
  //         },
  //       });

  //     const hasActiveInstance = new Map<string, boolean>();
  //     const workflowsList = new Map<string, Set<number>>();

  //     for (const step of stepsUsingObsoleteActions) {
  //       const actionCode = (step.data as Record<string, unknown>)
  //         .actionCode as string;
  //       if (!actionCode) continue;

  //       if (step.workflowVersion.workflowInstance.length > 0) {
  //         hasActiveInstance.set(actionCode, true);
  //       }

  //       if (!workflowsList.has(actionCode)) {
  //         workflowsList.set(actionCode, new Set());
  //       }
  //       workflowsList.get(actionCode)!.add(step.workflowVersion.workflowId);
  //     }

  //     const deletableActionIds: number[] = [];
  //     const allWorkflowIdsToDeactivate = new Set<number>();

  //     for (const action of obsoleteActions) {
  //       if (workflowsList.get(action.code)) continue;

  //       deletableActionIds.push(action.id);
  //       workflowsList
  //         .get(action.code)
  //         ?.forEach((id) => allWorkflowIdsToDeactivate.add(id));
  //     }

  //     await this.prisma.$transaction([
  //       ...(allWorkflowIdsToDeactivate.size > 0
  //         ? [
  //             this.prisma.workflow.updateMany({
  //               where: { id: { in: [...allWorkflowIdsToDeactivate] } },
  //               data: { status: WorkflowStatus.INACTIVE },
  //             }),
  //             this.prisma.workflowEventTimer.updateMany({
  //               where: { workflowId: { in: [...allWorkflowIdsToDeactivate] } },
  //               data: { active: false },
  //             }),
  //             this.prisma.workflowEventMessage.updateMany({
  //               where: { workflowId: { in: [...allWorkflowIdsToDeactivate] } },
  //               data: { active: false },
  //             }),
  //           ]
  //         : []),
  //       ...(deletableActionIds.length > 0
  //         ? [
  //             this.prisma.workflowAction.deleteMany({
  //               where: { id: { in: deletableActionIds } },
  //             }),
  //           ]
  //         : []),
  //     ]);
  //   }

  //   return { succes: true, message: 'workflow actions created succesfully' };
  // }

  async getAllActions() {
    const actionGroups = await this.prisma.workflowGroup.findMany({
      include: {
        workflowAction: {
          orderBy: { name: 'asc' },
          select: {
            name: true,
            code: true,
            description: true,
            fieldsUrl: true,
            fieldsMethod: true,
            fieldsProperties: true,
            actionUrl: true,
            actionMethod: true,
            actionProperties: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return actionGroups.map((group) => ({
      id: group.id,
      code: group.code,
      name: group.name,
      icon: group.icon,
      type: group.type,
      actions: group.workflowAction.map((action) => ({
        name: action.name,
        code: action.code,
        description: action.description,
        fieldsUrl: action.fieldsUrl,
        fieldsMethod: action.fieldsMethod,
        fieldsProperties: action.fieldsProperties,
        actionUrl: action.actionUrl,
        actionMethod: action.actionMethod,
        actionProperties: action.actionProperties,
      })),
    }));
  }

  async getActionById(actionId: number) {
    return this.prisma.workflowAction.findUnique({
      where: { id: actionId },
    });
  }

  async getActionByCode(workflowActionCode: string) {
    return this.prisma.workflowAction.findUnique({
      where: { code: workflowActionCode },
    });
  }

  async updateAction(actionId: number, bodyAction: Partial<Action>) {
    return this.prisma.workflowAction.update({
      where: { id: actionId },
      data: bodyAction,
    });
  }

  async getActionsByGroupCode(workflowGroupCode: string) {
    return this.prisma.workflowAction.findMany({
      where: { workflowGroupCode },
      orderBy: { name: 'asc' },
    });
  }

  async resolveActionFields({
    actionCode,
    params,
  }: {
    actionCode: string;
    params?: Record<string, string>;
  }) {
    const action = await this.prisma.workflowAction.findFirst({
      where: { code: actionCode },
    });

    if (!action?.fieldsUrl) return null;

    const search = params
      ? `?${new URLSearchParams(params).toString()}`
      : '';

    const fileds = await callMainApp({
      url: `${action.fieldsUrl}${search}`,
      method: action.fieldsMethod as any,
    });

    return fileds.ok ? fileds.data : null;
  }
}
