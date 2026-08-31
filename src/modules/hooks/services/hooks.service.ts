import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateHookDto, GetHooksDto, UpdateHookDto } from '../dto/hooks.dto';
import { AttachmentsService } from 'src/modules/attachments/services/attachments.service';

@Injectable()
export class HooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  async getAll(query: GetHooksDto) {
    const page = Number(query.page) || 1;
    const rowsPerPage = Number(query.rowsPerPage) || 20;
    const search = query.search;
    const paginated = query.paginated === 'true';
    const includeDeleted = query.includeDeleted === 'true';
    const onlyDeleted = query.onlyDeleted === 'true';

    const where = {
      ...(search && {
        description: { contains: search, mode: 'insensitive' as const },
      }),
      ...(!includeDeleted && {
        deletedAt: onlyDeleted ? { not: null } : null,
      }),
    };

    const [data, totalCount] = await this.prisma.$transaction([
      this.prisma.hook.findMany({
        where,
        ...(paginated && {
          skip: (page - 1) * rowsPerPage,
          take: rowsPerPage,
        }),
      }),
      this.prisma.hook.count({ where }),
    ]);

    const codes = data
      .map((h) => h.workflowEventMessageCode)
      .filter((c): c is string => !!c);

    const activeCodes = await this.checkHasWorkflow(codes);

    const result = data.map((hook) => ({
      ...hook,
      hasWorkflow: hook.workflowEventMessageCode
        ? activeCodes.has(hook.workflowEventMessageCode)
        : false,
    }));

    return { data: result, totalCount };
  }

  async getByToken(token: string) {
    const hook = await this.prisma.hook.findUnique({
      where: { createToken: token, deletedAt: null },
    });

    if (!hook) {
      throw new NotFoundException(`Hook with token ${token} not found`);
    }

    return hook;
  }

  async getById(id: number) {
    const hook = await this.prisma.hook.findUnique({
      where: { id, deletedAt: null },
      include: {
        hookSubmission: true,
      },
    });

    if (!hook) {
      throw new NotFoundException(`Hook ${id} not found`);
    }

    const activeCodes = await this.checkHasWorkflow(
      hook.workflowEventMessageCode ? [hook.workflowEventMessageCode] : [],
    );

    return {
      ...hook,
      hasWorkflow: hook.workflowEventMessageCode
        ? activeCodes.has(hook.workflowEventMessageCode)
        : false,
    };
  }

  private async checkHasWorkflow(codes: string[]): Promise<Set<string>> {
    if (codes.length === 0) return new Set();

    const messages = await this.prisma.workflowEventMessage.findMany({
      where: {
        code: { in: codes },
        active: true,
        workflow: { deletedAt: null, status: { not: 3 } },
      },
      select: { code: true },
    });

    return new Set(messages.map((m) => m.code));
  }

  async create({ description, active, createdByUserId }: CreateHookDto) {
    const newHook = await this.prisma.hook.create({
      data: {
        description,
        active: active ?? true,
        createToken: crypto.randomUUID(),
        createdByUserId,
      },
    });

    return { data: newHook };
  }

  async update({
    id,
    description,
    active,
    workflowEventMessageCode,
    updatedByUserId,
  }: { id: number } & UpdateHookDto) {
    const hook = await this.prisma.hook.update({
      where: { id },
      data: {
        description,
        active,
        workflowEventMessageCode,
        updatedByUserId,
        updatedAt: new Date(),
      },
    });

    return hook;
  }

  async delete(id: number) {
    const hook = await this.prisma.hook.findUniqueOrThrow({
      where: { id },
    });

    if (!hook.deletedAt) {
      const updated = await this.prisma.hook.update({
        where: { id: hook.id },
        data: { deletedAt: new Date() },
      });

      return { deletedRow: updated, deletionType: 'soft' };
    }

    const submissions = await this.prisma.hookSubmission.findMany({
      where: { hookId: hook.id },
      select: { uuid: true },
    });

    const submissionUuids = submissions.map((s) => s.uuid);
    await this.attachmentsService.deleteFilesFoldersByRefUuids(submissionUuids);

    await this.prisma.hookSubmission.deleteMany({
      where: { hookId: hook.id },
    });

    const deleted = await this.prisma.hook.delete({
      where: { id: hook.id },
    });

    return { deletedRow: deleted, deletionType: 'permanent' };
  }

  async restore({
    id,
    updatedByUserId,
  }: {
    id: number;
    updatedByUserId?: number;
  }) {
    const hook = await this.prisma.hook.update({
      where: { id },
      data: {
        deletedAt: null,
        updatedAt: new Date(),
        updatedByUserId,
      },
    });

    return hook;
  }

  async regenerateToken({
    id,
    updatedByUserId,
  }: {
    id: number;
    updatedByUserId?: number;
  }) {
    const hook = await this.prisma.hook.update({
      where: { id },
      data: {
        createToken: crypto.randomUUID(),
        updatedByUserId,
        updatedAt: new Date(),
      },
    });

    return hook;
  }
}
