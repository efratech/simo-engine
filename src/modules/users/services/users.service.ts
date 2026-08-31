import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateUsersDto, GetUsersDto, UpdateUsersDto } from '../dto/users.dto';
import * as bcrypt from 'bcrypt';
import { TableConfigViewType } from '../types/types';
import { SettingsCode } from '../../settings/types';
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly logger = new Logger(UsersService.name);

  async getAll(queryParams: GetUsersDto) {
    const { page, rowsPerPage, search, paginated, onlyDeleted } = queryParams;

    const where = {
      ...(search && { name: { contains: search, mode: 'insensitive' } }),
      deletedAt: onlyDeleted ? { not: null } : null,
    };

    const users = await this.prisma.user.findMany({
      ...(!paginated && {
        skip: (Number(page) - 1) * Number(rowsPerPage),
        take: Number(rowsPerPage),
        omit: { password: true },
      }),
      where,
    });

    const totalCount = await this.prisma.user.count({
      where,
    });

    return { data: users, totalCount };
  }

  async getById(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { userLanguage: true },
      omit: { password: true },
    });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }
    return user;
  }

  async getByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { userLanguage: true },
      omit: { password: true },
    });
    if (!user) {
      throw new NotFoundException(`User with Email ${email} not found`);
    }
    return user;
  }

  async create(data: CreateUsersDto) {
    const hashedPassword = await bcrypt.hash(data.password, 10);

    const user = await this.prisma.user.create({
      data: {
        ...data,
        password: hashedPassword,
      },
    });

    return user;
  }

  async createFirst(data: CreateUsersDto) {
    const hashedPassword = await bcrypt.hash(data.password, 10);

    const firstUser = await this.prisma.user.findFirst();
    if (firstUser) return;
    const user = await this.prisma.user.create({
      data: {
        ...data,
        password: hashedPassword,
      },
    });

    await this.prisma.settings.updateMany({
      where: { code: SettingsCode.START_TOKEN },
      data: { value: '' },
    });

    return user;
  }

  async getSessions(id: string) {
    const userId = Number(id);
    const sessions = await this.prisma.authSession.findMany({
      where: { userId },
    });
    return sessions;
  }

  async update(id: number, data: Partial<UpdateUsersDto>) {
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        languageId: data.languageId,
        ...data,
      },
    });
    return user;
  }

  async getLanguages() {
    const languages = await this.prisma.language.findMany();
    return languages;
  }

  async delete(id: number) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id } });

    //soft delete
    if (!user.deletedAt) {
      await this.prisma.user.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      return { deletionType: 'soft', user };
    }

    //hard delete
    await this.prisma.user.delete({ where: { id } });
  }

  async checkEmailUnicity(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    return !!user;
  }

  async changePassword(
    newPassword: string,
    userUuid: string,
    userEmail?: string,
  ) {
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    const user = await this.prisma.user.update({
      data: { password: hashedPassword },
      where: { uuid: userUuid, ...(userEmail && { email: userEmail }) },
      omit: { password: true },
    });

    return user;
  }

  async restore(id: number) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id, deletedAt: { not: null } },
    });

    await this.prisma.user.update({
      where: { id },
      data: { deletedAt: null },
    });
    return user;
  }

  async saveTableConfig(
    tableId: string,
    userId: number,
    state: Record<string, any>,
    viewType: TableConfigViewType = TableConfigViewType.Compact,
    refreshInterval: number | null = null,
  ) {
    try {
      await this.prisma.tableConfig.upsert({
        where: {
          tableId_userId: { tableId, userId },
        },
        update: {
          data: state as any,
          viewType,
          refreshInterval,
        },
        create: {
          tableId,
          userId,
          data: state as any,
          viewType,
          refreshInterval,
        },
      });

      return { success: true };
    } catch (error) {
      this.logger.error('Failed to save table layout', error);
      return { success: false };
    }
  }

  async getTableConfig(tableId: string, userId: number) {
    const config = await this.prisma.tableConfig.findUnique({
      where: { tableId_userId: { tableId, userId } },
    });

    return config?.data ?? null;
  }

  async getTableViewType(tableId: string, userId: number) {
    const config = await this.prisma.tableConfig.findUnique({
      where: { tableId_userId: { tableId, userId } },
      select: { viewType: true },
    });

    return config?.viewType ?? null;
  }

  async getTableRefreshInterval(tableId: string, userId: number) {
    const config = await this.prisma.tableConfig.findUnique({
      where: { tableId_userId: { tableId, userId } },
      select: { refreshInterval: true },
    });

    return config?.refreshInterval ?? null;
  }
}
