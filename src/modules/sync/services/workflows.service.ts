import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowsService } from 'src/modules/workflow-definitions/services/workflows.service';
import { VersionsService } from 'src/modules/workflow-definitions/services/versions.service';
import { FilesService } from 'src/modules/workflow-definitions/services/files.service';
import { compareXmls } from 'src/common/bpmn/xml-utils';
import { BpmnParserService } from 'src/modules/workflow-definitions/services/bpmn-parser.service';
import {
  WorkflowInstanceStatus,
  WorkflowStatus,
} from 'src/common/constants/workflow';
import { Action } from 'src/modules/workflow-definitions/types/action.types';
import { Group } from 'src/modules/workflow-definitions/types/group.types';
import { WorkflowRef } from 'src/modules/workflow-definitions/types/ref.types';
import { CreateSignalDto } from 'src/modules/workflow-events-queue/dto/signal-events.dto';
import { DefaultWorkflow, SyncWorkflowsParams } from '../types/worklfows.type';

@Injectable()
export class WorkflowsSyncService {
  private readonly logger = new Logger(WorkflowsSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly workflowsService: WorkflowsService,
    private readonly versionsService: VersionsService,
    private readonly filesService: FilesService,
    private readonly bpmnParser: BpmnParserService,
  ) {}

  async syncWorkflows(params: SyncWorkflowsParams) {
    const {
      defaultWorkflows,
      workflowGroups,
      workflowActions,
      workflowRefs,
      workflowSignals,
    } = params;

    const groupLabel =
      workflowGroups
        ?.map((g) => g.name)
        .filter(Boolean)
        .join(', ') || 'unknown';

    const syncSteps: { name: string; run: () => Promise<void> }[] = [
      { name: 'syncGroups', run: () => this.syncGroups(workflowGroups) },
      { name: 'syncActions', run: () => this.syncActions(workflowActions) },
      { name: 'syncRefs', run: () => this.syncRefs(workflowRefs) },
      { name: 'syncSignals', run: () => this.syncSignals(workflowSignals) },
      {
        name: 'syncDefaultWorkflows',
        run: () => this.syncDefaultWorkflows(defaultWorkflows),
      },
    ];

    const errors: { step: string; error: string }[] = [];

    for (const { name, run } of syncSteps) {
      try {
        await run();
        console.log(
          `✅ [Sync] → workflows → ${groupLabel} → ${name} completed successfully.`,
        );
      } catch (e: any) {
        errors.push({ step: name, error: e?.message ?? String(e) });
      }
    }

    if (errors.length > 0) {
      return {
        success: false,
        message: 'syncWorkflows completed with errors',
        errors,
      };
    }

    return { success: true, message: 'syncWorkflows completed' };
  }

  private async syncGroups(workflowGroups: Group[] | undefined) {
    if (!workflowGroups?.length) return;

    await this.prisma.$transaction(
      workflowGroups.map((group) =>
        this.prisma.workflowGroup.upsert({
          where: { code: group.code as string },
          update: group,
          create: group,
        }),
      ),
    );
  }

  private async syncActions(workflowActions: Action[] | undefined) {
    if (!workflowActions?.length) return;
    await this.prisma.$transaction(
      workflowActions.map((action) =>
        this.prisma.workflowAction.upsert({
          where: { code: action.code },
          create: { ...action },
          update: { ...action },
        }),
      ),
    );

    const groupCodes = [
      ...new Set(
        workflowActions.map((a) => a.workflowGroupCode).filter(Boolean),
      ),
    ] as string[];

    const sourceMap = new Map<string | null, string[]>();

    for (const action of workflowActions) {
      const source = action.source ?? null;
      const codes = sourceMap.get(source) || [];
      codes.push(action.code);
      sourceMap.set(source, codes);
    }

    const sourceEntries = [...sourceMap.entries()];

    const obsoleteActions = await this.prisma.workflowAction.findMany({
      where: {
        workflowGroupCode: { in: groupCodes },
        OR: sourceEntries.map(([source, codes]) => ({
          source,
          ...(codes.length > 0 && { code: { notIn: codes } }),
        })),
      },
      select: { id: true, code: true },
    });

    if (obsoleteActions.length === 0) return;

    const obsoleteCodes = obsoleteActions.map((a) => a.code);

    const stepsUsingObsoleteActions =
      await this.prisma.workflowVersionStep.findMany({
        where: {
          OR: obsoleteCodes.map((code) => ({
            data: { path: ['actionCode'], equals: code },
          })),
        },
        select: {
          data: true,
          workflowVersion: {
            select: {
              workflowId: true,
              workflowInstance: {
                where: {
                  status: { notIn: [WorkflowInstanceStatus.COMPLETED] },
                },
                select: { id: true },
              },
            },
          },
        },
      });

    const workflowsList = new Map<string, Set<number>>();

    for (const step of stepsUsingObsoleteActions) {
      const actionCode = (step.data as Record<string, unknown>)
        .actionCode as string;
      if (!actionCode) continue;

      if (!workflowsList.has(actionCode)) {
        workflowsList.set(actionCode, new Set());
      }
      workflowsList.get(actionCode)!.add(step.workflowVersion.workflowId);
    }

    const deletableActionIds: number[] = [];
    const allWorkflowIdsToDeactivate = new Set<number>();

    for (const action of obsoleteActions) {
      if (workflowsList.get(action.code)) continue;

      deletableActionIds.push(action.id);
      workflowsList
        .get(action.code)
        ?.forEach((id) => allWorkflowIdsToDeactivate.add(id));
    }

    await this.prisma.$transaction([
      ...(allWorkflowIdsToDeactivate.size > 0
        ? [
            this.prisma.workflow.updateMany({
              where: { id: { in: [...allWorkflowIdsToDeactivate] } },
              data: { status: WorkflowStatus.INACTIVE },
            }),
            this.prisma.workflowEventTimer.updateMany({
              where: { workflowId: { in: [...allWorkflowIdsToDeactivate] } },
              data: { active: false },
            }),
            this.prisma.workflowEventMessage.updateMany({
              where: { workflowId: { in: [...allWorkflowIdsToDeactivate] } },
              data: { active: false },
            }),
          ]
        : []),
      ...(deletableActionIds.length > 0
        ? [
            this.prisma.workflowAction.deleteMany({
              where: { id: { in: deletableActionIds } },
            }),
          ]
        : []),
    ]);
  }

  private async syncRefs(workflowRefs: WorkflowRef[] | undefined) {
    if (!workflowRefs?.length) return;

    await this.prisma.$transaction(
      workflowRefs.map((ref) => {
        //@ts-ignore
        const { infoUrl, infoMethod, ...refData } = ref;

        return this.prisma.workflowRef.upsert({
          where: { code: refData.code },
          create: refData,
          update: refData,
        });
      }),
    );
  }

  private async syncSignals(workflowSignals: CreateSignalDto[] | undefined) {
    if (!workflowSignals?.length) return;
    await this.prisma.$transaction(
      workflowSignals.map((signal) =>
        this.prisma.workflowEventSignal.upsert({
          where: { code: signal.code },
          create: { code: signal.code, dataStructure: signal.dataStructure },
          update: { dataStructure: signal.dataStructure },
        }),
      ),
    );
  }

  private async syncDefaultWorkflows(
    defaultWorkflows: DefaultWorkflow[] | undefined,
  ) {
    if (!defaultWorkflows?.length) return;

    for (const defaultWorkflow of defaultWorkflows) {
      const extractedElements = await this.bpmnParser.extractProcessElements(
        defaultWorkflow.xmlContent,
      );

      const existingWorkflow = await this.prisma.workflow.findUnique({
        where: { code: defaultWorkflow.code },
        include: { workflowVersion: { take: 1, orderBy: { version: 'desc' } } },
      });

      if (existingWorkflow) {
        await this.prisma.workflow.update({
          where: { id: existingWorkflow.id },
          data: {
            name: defaultWorkflow.workflowName,
            displayInstances: defaultWorkflow.displayInstances,
            deleteOldInstances: defaultWorkflow.deleteOldInstances,
            maxNoOfInstances: defaultWorkflow.maxNoOfInstances,
            createdByUserId: 1,
            updatedAt: new Date(),
          },
        });

        const latestVersion = await this.prisma.workflowVersion.findFirst({
          where: { workflowId: existingWorkflow.id },
          orderBy: { version: 'desc' },
          include: { workflowFile: true },
        });

        if (!latestVersion) {
          throw new HttpException(
            'Action default-workflow:No workflow version found',
            HttpStatus.NOT_FOUND,
          );
        }

        if (!latestVersion.workflowFileId) {
          throw new HttpException(
            'Action default-workflow:No workflow file found',
            HttpStatus.NOT_FOUND,
          );
        }

        const existingXmlContent = await this.filesService.getFileById(
          latestVersion.workflowFileId,
        );

        const xmlsAreEqual = await compareXmls(
          defaultWorkflow.xmlContent,
          existingXmlContent.content,
        );

        if (xmlsAreEqual === false) {
          await this.versionsService.createNewPublishedVersion({
            workflowId: existingWorkflow.id,
            extractedElements,
            xml: defaultWorkflow.xmlContent,
          });
        }
      } else {
        const workflow = await this.workflowsService.createWorkflow({
          name: defaultWorkflow.workflowName,
          code: defaultWorkflow.code,
          default: true,
          displayInstances: defaultWorkflow.displayInstances,
          status: WorkflowStatus.ACTIVE,
          createdByUserId: 1,
        });

        await this.versionsService.publishExistingVersion({
          //@ts-ignore
          workflowId: workflow.newWorkflow.id,
          extractedElements,
          xml: defaultWorkflow.xmlContent,
        });
      }
    }
  }
}
