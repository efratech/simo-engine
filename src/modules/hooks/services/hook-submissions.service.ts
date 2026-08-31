import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { SpaceType } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CreateHookSubmissionDto,
  GetHookSubmissionsDto,
  UpdateHookSubmissionDto,
} from '../dto/hook-submissions.dto';
import { EventsQueueService } from 'src/modules/workflow-events-queue/services/events-queue.service';
import {
  GroupCode,
  WorkflowEventQueueStatus,
  WorkflowEventType,
  RefCode,
} from 'src/common/constants/workflow';
import { parseStringPromise } from 'xml2js';
import { AttachmentsService } from 'src/modules/attachments/services/attachments.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class HookSubmissionsService {
  private readonly logger = new Logger(HookSubmissionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventsQueueService: EventsQueueService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  async create({
    hookId,
    dataJson,
    dataOriginal,
    dataFormat,
    createdByUserId,
  }: CreateHookSubmissionDto) {
    const hook = await this.prisma.hook.findUnique({
      where: { id: hookId, deletedAt: null },
    });

    if (!hook) {
      throw new NotFoundException(`Hook ${hookId} not found`);
    }

    return this.prisma.hookSubmission.create({
      data: {
        hookId: hook.id,
        dataJson,
        dataOriginal,
        dataFormat,
        createdByUserId,
      },
    });
  }

  async getAll({
    page: rawPage,
    rowsPerPage: rawRows,
    hookId: rawHookId,
    paginated: rawPaginated,
    includeDeleted: rawIncludeDeleted,
    onlyDeleted: rawOnlyDeleted,
  }: GetHookSubmissionsDto) {
    const page = rawPage ? parseInt(rawPage) : 1;
    const rowsPerPage = rawRows ? parseInt(rawRows) : 20;
    const hookId = rawHookId ? Number(rawHookId) : undefined;
    const paginated = rawPaginated === 'true';
    const includeDeleted = rawIncludeDeleted === 'true';
    const onlyDeleted = rawOnlyDeleted === 'true';

    const where = {
      ...(!includeDeleted && {
        deletedAt: onlyDeleted ? { not: null } : null,
      }),
      ...(hookId ? { hookId } : {}),
    };

    const [data, totalCount] = await this.prisma.$transaction([
      this.prisma.hookSubmission.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...(paginated && {
          skip: (page - 1) * rowsPerPage,
          take: rowsPerPage,
        }),
      }),
      this.prisma.hookSubmission.count({ where }),
    ]);

    return { data, totalCount };
  }

  async getById(id: number) {
    const submission = await this.prisma.hookSubmission.findUnique({
      where: { id },
      include: { hook: true },
    });

    if (!submission) {
      throw new NotFoundException(`HookSubmission ${id} not found`);
    }

    return submission;
  }

  async delete(id: number) {
    const submission = await this.prisma.hookSubmission.findUniqueOrThrow({
      where: { id },
    });

    if (!submission.deletedAt) {
      const softDeleted = await this.prisma.hookSubmission.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      return { deletedRow: softDeleted, deletionType: 'soft' };
    }

    const deleted = await this.prisma.hookSubmission.delete({ where: { id } });
    await this.attachmentsService.deleteFilesFoldersByRefUuids([
      submission.uuid,
    ]);

    return { deletedRow: deleted, deletionType: 'permanent' };
  }

  async restore(id: number, updatedByUserId?: number) {
    return this.prisma.hookSubmission.update({
      where: { id },
      data: { deletedAt: null, updatedByUserId, updatedAt: new Date() },
    });
  }

  async update({ id, ...dto }: { id: number } & UpdateHookSubmissionDto) {
    const submission = await this.prisma.hookSubmission.findUnique({
      where: { id },
    });

    if (!submission) {
      throw new NotFoundException(`HookSubmission ${id} not found`);
    }

    return this.prisma.hookSubmission.update({
      where: { id },
      data: {
        status: dto.status,
        updatedByUserId: dto.updatedByUserId,
        updatedAt: new Date(),
      },
    });
  }

  async processSubmission({
    token,
    body,
    contentType,
    files = [],
  }: {
    token: string;
    body: any;
    contentType: string;
    files?: Express.Multer.File[];
  }) {
    const hook = await this.prisma.hook.findUnique({
      where: { createToken: token, deletedAt: null },
    });

    if (!hook) {
      throw new NotFoundException(`Hook with token ${token} not found`);
    }

    if (!hook.active) {
      throw new BadRequestException('Inactive Hook');
    }

    const { dataFormat, dataOriginal, dataJson } = await this.parseBody({
      body,
      contentType,
      files,
    });

    const submissionUuid = uuidv4();
    await this.storeSubmissionFiles({
      files,
      dataJson,
      submissionUuid,
      hookCreatedByUserId: hook.createdByUserId,
    });

    const submission = await this.prisma.hookSubmission.create({
      data: {
        uuid: submissionUuid,
        hookId: hook.id,
        dataJson,
        dataOriginal,
        dataFormat,
      },
    });

    if (hook.workflowEventMessageCode) {
      await this.eventsQueueService.createQueueEvent({
        refCode: RefCode.Hook,
        refUuid: submission.uuid,
        eventType: WorkflowEventType.MESSAGE,
        status: WorkflowEventQueueStatus.NEW,
        data: { hookSubmission: submission } as any,
        eventData: { code: hook.workflowEventMessageCode } as any,
      } as any);
    }

    return submission;
  }

  private async storeSubmissionFiles({
    files,
    dataJson,
    submissionUuid,
    hookCreatedByUserId,
  }: {
    files: Express.Multer.File[];
    dataJson: Record<string, any>;
    submissionUuid: string;
    hookCreatedByUserId: number | null;
  }) {
    const wpUrls = this.extractWpContentUrls(dataJson);

    if (files.length === 0 && wpUrls.length === 0) return;

    const space = await this.prisma.space.findFirst({
      where: { code: GroupCode.Hook, type: SpaceType.SYSTEM },
    });

    if (!space) {
      throw new InternalServerErrorException(
        'Hook system space not found, file storage is not configured',
      );
    }

    const user = { id: hookCreatedByUserId ?? 1 };
    const storeOptions = {
      refUuid: submissionUuid,
      refCode: RefCode.Hook,
    };

    // Store uploaded multipart files
    if (files.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        await this.attachmentsService.storeFiles({
          tx,
          files: files.map((f) => ({
            fileName: f.originalname,
            buffer: f.buffer,
          })),
          spaceId: space.id,
          user,
          options: storeOptions,
        });
      });
    }

    // Store files fetched from wp-content URLs found in dataJson values
    const wpFiles: { fileName: string; buffer: Buffer }[] = [];

    for (const url of wpUrls) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) continue;

        const buffer = Buffer.from(await response.arrayBuffer());
        const fileName = url.split('/').pop()!;
        wpFiles.push({ fileName, buffer });
      } catch (e) {
        this.logger.error(`Failed to fetch file from URL: ${url}`, e);
      }
    }

    if (wpFiles.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        await this.attachmentsService.storeFiles({
          tx,
          files: wpFiles,
          spaceId: space.id,
          user,
          options: storeOptions,
        });
      });
    }
  }

  private extractWpContentUrls(dataJson: Record<string, any>): string[] {
    const urls: string[] = [];

    for (const value of Object.values(dataJson)) {
      if (typeof value === 'string' && value.includes('http')) {
        urls.push(
          ...value
            .split(/[\s,]+/)
            .map((v) => v.trim())
            .filter((v) => v.startsWith('http') && v.includes('wp-content')),
        );
      } else if (Array.isArray(value)) {
        urls.push(
          ...value.filter(
            (v) =>
              typeof v === 'string' &&
              v.startsWith('http') &&
              v.includes('wp-content'),
          ),
        );
      }
    }

    return urls;
  }

  private async parseBody({
    body,
    contentType,
    files,
  }: {
    body: any;
    contentType: string;
    files: Express.Multer.File[];
  }): Promise<{
    dataFormat: string;
    dataOriginal: string | null;
    dataJson: Record<string, any>;
  }> {
    const type =
      [
        'multipart/form-data',
        'application/json',
        'application/xml',
        'text/xml',
        'application/x-www-form-urlencoded',
        'text/plain',
        'text/html',
        'application/javascript',
        'text/javascript',
      ].find((t) => contentType.includes(t)) ?? 'unknown';

    switch (type) {
      case 'multipart/form-data': {
        const formDataJson: Record<string, any> = {
          ...(typeof body === 'object' && body !== null ? body : {}),
        };

        // Include file metadata in the JSON record
        for (const file of files) {
          const meta = {
            name: file.originalname,
            type: file.mimetype,
            size: file.size,
          };
          const existing = formDataJson[file.fieldname];
          if (existing === undefined) {
            formDataJson[file.fieldname] = meta;
          } else if (Array.isArray(existing)) {
            existing.push(meta);
          } else {
            formDataJson[file.fieldname] = [existing, meta];
          }
        }

        const dataJson: Record<string, any> = {};
        for (const [key, value] of Object.entries(formDataJson)) {
          if (key.startsWith('form[')) {
            dataJson[key.replace('[', '_').replace(']', '')] = value;
          } else if (key.startsWith('fields[') && key.includes('[id]')) {
            const fieldValue = formDataJson[`fields[${value}][value]`];
            const fieldTitle = formDataJson[`fields[${value}][title]`];
            dataJson[fieldTitle] = fieldValue;
          } else if (!(key.startsWith('form[') || key.startsWith('fields['))) {
            dataJson[key] = value;
          }
        }

        return {
          dataFormat: 'form-data',
          dataOriginal: JSON.stringify(formDataJson),
          dataJson,
        };
      }
      case 'application/json': {
        const dataJson =
          typeof body === 'object' && body !== null
            ? (body as Record<string, any>)
            : {};
        return {
          dataFormat: 'json',
          dataOriginal: JSON.stringify(dataJson),
          dataJson,
        };
      }
      case 'application/xml':
      case 'text/xml': {
        const raw = typeof body === 'string' ? body : '';
        try {
          const dataJson = await parseStringPromise(raw, {
            explicitArray: false,
          });
          return { dataFormat: 'xml', dataOriginal: raw, dataJson };
        } catch {
          throw new BadRequestException('Invalid XML');
        }
      }
      case 'application/x-www-form-urlencoded': {
        const dataJson: Record<string, any> =
          typeof body === 'object' && body !== null
            ? (body as Record<string, any>)
            : typeof body === 'string'
              ? Object.fromEntries(new URLSearchParams(body))
              : {};
        const dataOriginal = new URLSearchParams(
          dataJson as Record<string, string>,
        ).toString();
        return { dataFormat: 'urlencoded', dataOriginal, dataJson };
      }
      case 'text/plain': {
        const raw = typeof body === 'string' ? body : '';
        return {
          dataFormat: 'text',
          dataOriginal: raw,
          dataJson: { text: raw },
        };
      }
      case 'text/html': {
        const raw = typeof body === 'string' ? body : '';
        return {
          dataFormat: 'html',
          dataOriginal: raw,
          dataJson: { html: raw },
        };
      }
      case 'application/javascript':
      case 'text/javascript': {
        const raw = typeof body === 'string' ? body : '';
        return {
          dataFormat: 'javascript',
          dataOriginal: raw,
          dataJson: { javascript: raw },
        };
      }
      default:
        return {
          dataFormat: 'unknown',
          dataOriginal: typeof body === 'string' ? body : null,
          dataJson: {},
        };
    }
  }
}
