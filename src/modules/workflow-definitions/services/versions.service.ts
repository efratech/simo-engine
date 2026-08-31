import {
  forwardRef,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { FilesService } from './files.service';
import { WorkflowsService } from './workflows.service';
import { ProcessorService } from './processor.service';
import {
  BpmnStepType,
  WorkflowInstanceStatus,
  WorkflowStatus,
  WorkflowVersionStatus,
  WorkflowEventType,
} from 'src/common/constants/workflow';
import { createBpmnModdle } from 'src/common/bpmn/bpmn-moddle';

@Injectable()
export class VersionsService {
  private readonly logger = new Logger(VersionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fileService: FilesService,
    @Inject(forwardRef(() => WorkflowsService))
    private readonly workflowService: WorkflowsService,
    @Inject(forwardRef(() => ProcessorService))
    private readonly workflowProcessorService: ProcessorService,
  ) {}

  async isVersionRunnable(workflowVersionId: number): Promise<boolean> {
    const startEventSteps = await this.prisma.workflowVersionStep.findMany({
      where: {
        workflowVersionId,
        bpmnStepType: BpmnStepType.START_EVENT,
      },
      select: { data: true },
    });

    const hasRootStartEvent = startEventSteps.some(
      (step) => !(step.data as any)?.subProcessId,
    );

    if (!hasRootStartEvent) {
      const reason = startEventSteps.length
        ? 'its only start events are inside sub-processes'
        : 'it has no start event';

      const version = await this.prisma.workflowVersion.findUnique({
        where: { id: workflowVersionId },
        select: { version: true, workflow: { select: { name: true } } },
      });

      this.logger.error(
        `Instance cannot be started for workflow "${version?.workflow?.name ?? 'unknown'}" ` +
          `(version ${version?.version ?? '?'}, versionId ${workflowVersionId}): ${reason}.`,
      );
    }

    return hasRootStartEvent;
  }

  async createVersion(params: {
    workflowId: number;
    version: number;
    publishStatus: number;
    workflowFileId?: number | null;
    publishedAt?: Date;
    archivedAt?: Date;
  }) {
    return this.prisma.workflowVersion.create({
      data: {
        workflowId: params.workflowId,
        version: params.version,
        publishStatus: params.publishStatus,
        workflowFileId: params.workflowFileId ?? null,
        publishedAt: params.publishedAt || null,
        archivedAt: params.archivedAt || null,
      },
    });
  }

  async updateVersion(params: {
    workflowVersionId: number;
    version?: number;
    publishStatus?: number;
    workflowFileId?: number | null;
    publishedAt?: Date;
    archivedAt?: Date;
  }) {
    return this.prisma.workflowVersion.update({
      where: { id: params.workflowVersionId },
      data: {
        version: params.version,
        publishStatus: params.publishStatus,
        workflowFileId: params.workflowFileId ?? null,
        publishedAt: params.publishedAt || null,
        archivedAt: params.archivedAt || null,
      },
    });
  }

  async deleteVersion(workflowVersionId: number) {
    await this.prisma.workflowVersion.delete({
      where: { id: workflowVersionId },
    });
    return { succes: true, deleteType: 'permanent' };
  }

  async getVersionByWorkflowId(workflowId: number) {
    return this.prisma.workflowVersion.findFirst({
      where: { workflowId, publishStatus: WorkflowVersionStatus.PUBLISHED },
      orderBy: { version: 'desc' },
      include: {
        workflow: {
          select: { id: true, status: true, deletedAt: true },
        },
      },
    });
  }

  async getLatestVersion(workflowId: number) {
    return this.prisma.workflowVersion.findFirst({
      where: { workflowId },
      orderBy: { version: 'desc' },
      include: {
        workflowFile: true,
        workflow: { select: { startEventType: true } },
      },
    });
  }

  async getLatestPublishedVersion(workflowId: number) {
    return this.prisma.workflowVersion.findFirst({
      where: { workflowId, publishStatus: WorkflowVersionStatus.PUBLISHED },
      orderBy: { version: 'desc' },
      include: {
        workflow: { select: { startEventType: true } },
      },
    });
  }

  async getAllVersions(workflowId: number) {
    const workflowVersions = await this.prisma.workflowVersion.findMany({
      where: { workflowId },
      include: {
        workflowInstance: {
          where: {
            status: {
              in: [
                WorkflowInstanceStatus.RUNNING,
                WorkflowInstanceStatus.CREATED,
                WorkflowInstanceStatus.FAILED,
              ],
            },
          },
        },
        workflow: true,
        workflowVersionStep: true,
      },
    });

    return Promise.all(
      workflowVersions.map(async (version) => {
        let workflowFile: any = null;
        if (version.workflowFileId) {
          workflowFile = await this.fileService.getFileById(
            version.workflowFileId,
          );
        }
        return {
          ...version,
          workflowFile,
          startEventType: version.workflow.startEventType,
        };
      }),
    );
  }

  async createVersionSteps(params: {
    steps: any[];
    workflowVersionId: number;
  }) {
    try {
      const { steps, workflowVersionId } = params;
      for (const step of steps) {
        const finalData: any = { ...(step.data || {}) };

        await this.prisma.workflowVersionStep.create({
          data: {
            workflowVersionId,
            bpmnStepType: step.bpmnStepType,
            bpmnStepId: step.bpmnStepId,
            ...(step.bpmnStepName && { bpmnStepName: step.bpmnStepName }),
            ...(step.bpmnStepDocumentation && {
              bpmnStepDocumentation: step.bpmnStepDocumentation,
            }),
            data: finalData,
          },
        });
      }
    } catch (error: any) {
      console.error('Error creating workflow steps', error);
      throw new Error('Error creating workflow steps');
    }
  }

  async publishExistingVersion(params: {
    workflowId: number;
    extractedElements?: any;
    xml?: string;
  }) {
    const { workflowId, extractedElements, xml } = params;
    const workflowVersion = await this.getLatestVersion(workflowId);
    const workflow = await this.workflowService.getWorkflowById(workflowId);

    if (!workflowVersion) {
      throw new HttpException(
        'No workflow version found',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.prisma.workflow.update({
      where: { id: workflowId },
      data: { status: WorkflowStatus.ACTIVE },
    });

    await this.workflowProcessorService.processStartEventType({
      workflowId,
      workflowSteps: extractedElements,
    });

    await this.updateVersion({
      workflowVersionId: workflowVersion.id,
      publishStatus: WorkflowVersionStatus.PUBLISHED,
      workflowFileId: workflowVersion.workflowFileId,
      publishedAt: new Date(),
    });

    if (!workflowVersion.workflowFileId) {
      throw new HttpException(
        'No workflow version found',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.fileService.updateFile({
      id: workflowVersion.workflowFileId,
      workflowFileDto: {
        name: `${workflow?.workflow?.name}_version_${workflowVersion.version}.bpmn`,
        content: xml || '',
      },
    });

    await this.createVersionSteps({
      steps: extractedElements,
      workflowVersionId: workflowVersion.id,
    });

    await this.prisma.workflowVersion.updateMany({
      where: {
        workflowId,
        id: { not: workflowVersion.id },
        publishStatus: WorkflowVersionStatus.PUBLISHED,
      },
      data: {
        publishStatus: WorkflowVersionStatus.ARCHIVED,
        archivedAt: new Date(),
      },
    });

    const workflowEventMessage =
      await this.prisma.workflowEventMessage.findFirst({
        where: { workflowId, active: true },
        select: { code: true },
      });

    return {
      ...workflow,
      version: workflowVersion.version,
      messageCode: workflowEventMessage?.code || null,
    };
  }

  async createNewPublishedVersion(params: {
    workflowId: number;
    extractedElements?: any;
    xml?: string;
  }) {
    const { workflowId, extractedElements, xml } = params;
    let workflowVersion = await this.getLatestVersion(workflowId);

    if (!workflowVersion) {
      throw new HttpException(
        'Action createNewPublishedVersion:No workflow version found',
        HttpStatus.NOT_FOUND,
      );
    }

    const workflow = await this.workflowService.getWorkflowById(workflowId);

    await this.prisma.workflow.update({
      where: { id: workflowId },
      data: { status: WorkflowStatus.ACTIVE },
    });

    await this.workflowProcessorService.processStartEventType({
      workflowId,
      workflowSteps: extractedElements,
    });

    const workflowFile = await this.fileService.createFile({
      name: `${workflow?.workflow?.name}_version_${workflowVersion.version + 1}.bpmn`,
      content: xml || '',
    });

    await this.createVersion({
      workflowId,
      version: workflowVersion.version + 1,
      publishStatus: WorkflowVersionStatus.PUBLISHED,
      workflowFileId: workflowFile.id,
      publishedAt: new Date(),
    });

    workflowVersion = await this.getLatestVersion(workflowId);

    if (!workflowVersion) {
      throw new HttpException(
        'Action createNewPublishedVersion:No workflow version found',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.createVersionSteps({
      steps: extractedElements,
      workflowVersionId: workflowVersion.id,
    });

    await this.prisma.workflowVersion.updateMany({
      where: {
        workflowId,
        id: { not: workflowVersion.id },
        publishStatus: WorkflowVersionStatus.PUBLISHED,
      },
      data: {
        publishStatus: WorkflowVersionStatus.ARCHIVED,
        archivedAt: new Date(),
      },
    });

    const workflowEventMessage =
      await this.prisma.workflowEventMessage.findFirst({
        where: { workflowId, active: true },
        select: { code: true },
      });

    return {
      ...workflow,
      version: workflowVersion?.version,
      messageCode: workflowEventMessage?.code || null,
    };
  }

  async checkImportStartEventType(params: {
    workflowId: number;
    uploadedXmlContent: string;
  }) {
    const { workflowId, uploadedXmlContent } = params;

    await this.validateBpmnXml(uploadedXmlContent);

    let isStartEventTypeChanged = false;
    const latestPublishedVersion = await this.prisma.workflowVersion.findFirst({
      where: {
        workflowId,
        publishStatus: WorkflowVersionStatus.PUBLISHED,
      },
      include: {
        workflow: {
          select: {
            startEventType: true,
          },
        },
      },
      orderBy: { version: 'desc' },
    });

    const latestStartEventType =
      latestPublishedVersion?.workflow?.startEventType ?? null;

    const uploadedStartEventType =
      this.extractStartEventType(uploadedXmlContent);

    if (latestStartEventType)
      isStartEventTypeChanged = uploadedStartEventType !== latestStartEventType;

    let isWorkflowRefChanged = false;
    if (
      latestStartEventType === WorkflowEventType.MESSAGE &&
      uploadedStartEventType === WorkflowEventType.MESSAGE
    ) {
      const publishedMessage = await this.prisma.workflowEventMessage.findFirst(
        {
          where: { workflowId },
        },
      );
      const publishedRef = publishedMessage?.workflowRefCode ?? null;

      if (publishedRef) {
        const uploadedRef = this.extractWorkflowRefCode(uploadedXmlContent);
        isWorkflowRefChanged = uploadedRef !== publishedRef;
      }
    }

    return { isStartEventTypeChanged, isWorkflowRefChanged };
  }

  private async validateBpmnXml(xmlContent: string): Promise<void> {
    try {
      const moddle = createBpmnModdle();
      await moddle.fromXML(xmlContent);
    } catch {
      throw new BadRequestException('Invalid BPMN XML content');
    }
  }

  private extractStartEventType(xmlContent: string): WorkflowEventType | null {
    const startEventMatch = xmlContent.match(
      /<bpmn:startEvent[^>]*>([\s\S]*?)<\/bpmn:startEvent>/,
    );

    if (!startEventMatch) return null;

    const content = startEventMatch[1];

    if (content.includes('<bpmn:timerEventDefinition'))
      return WorkflowEventType.TIMER;
    if (content.includes('<bpmn:signalEventDefinition'))
      return WorkflowEventType.SIGNAL;
    if (content.includes('<bpmn:messageEventDefinition'))
      return WorkflowEventType.MESSAGE;
    return WorkflowEventType.MANUAL;
  }

  private extractWorkflowRefCode(xmlContent: string): string | null {
    const startEventOpenTag = xmlContent.match(/<bpmn:startEvent[^>]*>/)?.[0];
    if (!startEventOpenTag) return null;

    const refMatch = startEventOpenTag.match(/workflowRefCode="([^"]*)"/);
    return refMatch?.[1] || null;
  }
}
