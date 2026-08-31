import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { UpdateIntegrationTypeDto } from '../../integration-definitions/dto/update-integration-type.dto';
import { QueryIntegrationTypesDto } from '../../integration-definitions/dto/query-integration-types.dto';
import { v4 as uuidv4 } from 'uuid';
import { exec } from 'child_process';
import { promisify } from 'util';
import { IntegrationEngineStatus } from 'src/common/types/integration.types';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';

const execAsync = promisify(exec);

@Injectable()
export class IntegrationTypesService {
  private readonly logger = new Logger(IntegrationTypesService.name);

  constructor(
    private prisma: PrismaService,
    public apiJwt: ApiJwtService,
  ) {}

  async getStatus() {
    return {
      integrationEngineStatus: IntegrationEngineStatus.ONLINE,
      message: 'Integration engine is running',
    };
  }

  async findAll(query: QueryIntegrationTypesDto) {
    const {
      page,
      rowsPerPage,
      search,
      paginated,
      includeDeleted,
      onlyDeleted,
      active,
    } = query;

    if (!paginated && (!page || !rowsPerPage)) {
      throw new BadRequestException("'page' and 'rowsPerPage' is required");
    }

    const where = {
      ...(search && {
        name: { contains: search, mode: 'insensitive' as const },
      }),
      ...(!includeDeleted && {
        deletedAt: onlyDeleted ? { not: null } : null,
      }),
      ...(active !== undefined && { active: active === 'true' }),
    };
    const pageNum = Number(page) || 1;
    const rowsNum = Number(rowsPerPage) || 10;

    const [data, totalCount] = await Promise.all([
      this.prisma.integrationType.findMany({
        ...(!paginated &&
          rowsNum !== undefined &&
          pageNum !== undefined && {
            skip: (pageNum - 1) * rowsNum,
            take: rowsNum,
          }),
        where,
        orderBy: { createdAt: 'desc' },
        include: { integrationAction: true, integration: true },
      }),
      this.prisma.integrationType.count({ where }),
    ]);

    return { data, totalCount };
  }

  async findOne(id: number) {
    const integrationType = await this.prisma.integrationType.findUnique({
      where: { id },
      include: {
        integrationAction: true,
        integration: {
          include: {
            integrationConnection: true,
          },
        },
      },
    });

    if (!integrationType) {
      throw new NotFoundException(`Integration type with ID ${id} not found`);
    }

    return integrationType;
  }

  private extractImports(source: string): string[] {
    const mods: string[] = [];
    const re =
      /import\s+(?:.+?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(source))) {
      const spec = (m[1] ?? m[2] ?? m[3])?.trim();
      if (!spec) continue;
      if (spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('@/'))
        continue;

      if (spec.startsWith('@')) {
        const parts = spec.split('/');
        if (parts.length >= 2) {
          mods.push(`${parts[0]}/${parts[1]}`);
        } else {
          mods.push(parts[0]);
        }
      } else {
        mods.push(spec.split('/')[0]);
      }
    }
    return Array.from(new Set(mods));
  }

  private async installDependencies(packages: string[]): Promise<void> {
    if (!packages || packages.length === 0) return;

    const normalizedPkgs = packages.map((pkg) =>
      pkg === 'node-fetch' ? 'node-fetch@2' : pkg,
    );

    try {
      const installCmd = `npm install ${normalizedPkgs.join(' ')} --prefix dynamic_modules`;

      const { stdout, stderr } = await execAsync(installCmd, {
        cwd: process.cwd(),
      });
    } catch (err: any) {
      this.logger.error(
        ` Failed to install dependencies [${normalizedPkgs.join(', ')}]: ${err.message}`,
      );
      throw new BadRequestException(
        `Failed to install dependencies: ${err?.message || err}`,
      );
    }
  }

  private getActionDependencies(actions?: { script?: string }[]): string[] {
    const packages = new Set<string>();

    if (actions?.length) {
      for (const action of actions) {
        const imports = this.extractImports(action.script || '');
        imports.forEach((pkg) => packages.add(pkg));
      }
    }

    return Array.from(packages);
  }

  private async installActionDependencies(actions?: { script?: string }[]) {
    const packages = this.getActionDependencies(actions);

    if (packages.length > 0) {
      await this.installDependencies(packages);
      console.log(
        `✅ [Sync] → integrations → dependencies → ${packages.join(', ')}`,
      );
    } else {
      this.logger.log('No external dependencies found.');
    }

    return packages;
  }

  async createIntegrationType(yamlData: any, userId: number) {
    if (!yamlData?.integrationType?.name) {
      throw new BadRequestException(
        'Invalid YAML structure: integrationType.name is required',
      );
    }

    await this.installActionDependencies(yamlData.actions);

    const integrationType = await this.prisma.integrationType.create({
      data: {
        uuid: uuidv4(),
        name: yamlData.integrationType.name,
        type: yamlData.integrationType.type,
        active: yamlData.integrationType.active ?? true,
        isDefault: yamlData.integrationType.isDefault ?? false,
        description: yamlData.integrationType.description || null,
        integrationFields: yamlData.integrationType.integrationFields || {},
        connectionFields: yamlData.integrationType.connectionFields || {},
        allowMultipleConnections:
          yamlData.integrationType.allowMultipleConnections ?? true,
        allowMultipleIntegrations:
          yamlData.integrationType.allowMultipleIntegrations ?? true,
        code: yamlData.integrationType.code || null,
        icon: yamlData.integrationType.icon || null,
        createdByUserId: userId,
        createdAt: new Date(),
      } as any,
    });

    const createdActions: any[] = [];
    if (yamlData.actions && yamlData.actions.length > 0) {
      for (const actionData of yamlData.actions) {
        const action = await this.prisma.integrationAction.create({
          data: {
            name: actionData.name,
            description: actionData.description || null,
            params: actionData.params || {},
            script: actionData.script || null,
            code: actionData.code || null,
            integrationTypeId: integrationType.id,
            createdAt: new Date(),
          } as any,
        });
        createdActions.push(action);
      }
    }

    const result = { integrationType, actions: createdActions };

    return {
      success: true,
      message: 'IntegrationType created successfully from YAML',
      data: result,
    };
  }

  async update(id: number, updateIntegrationTypeDto: UpdateIntegrationTypeDto) {
    const existingIntegrationType =
      await this.prisma.integrationType.findUnique({
        where: { id },
      });

    if (!existingIntegrationType) {
      throw new NotFoundException(`Integration type with ID ${id} not found`);
    }

    const { updatedByUserId, ...data } = updateIntegrationTypeDto;

    return this.prisma.integrationType.update({
      where: { id },
      data: {
        ...data,
        updatedByUserId,
        updatedAt: new Date(),
      },
    });
  }

  async updateByCode(
    code: string,
    updateIntegrationTypeDto: UpdateIntegrationTypeDto,
  ) {
    const existingIntegrationType = await this.prisma.integrationType.findFirst(
      {
        where: { code },
      },
    );
    if (!existingIntegrationType) {
      throw new NotFoundException(
        `Integration type with code ${code} not found`,
      );
    }

    const {
      updatedByUserId,
      actions,
      dependencies,
      installDependencies,
      ...data
    } = updateIntegrationTypeDto;

    if (installDependencies !== false) {
      await this.installActionDependencies(actions);
    }

    const updatedIntegrationType = await this.prisma.integrationType.update({
      where: { id: existingIntegrationType.id },
      data: {
        ...data,
        updatedByUserId,
        updatedAt: new Date(),
      },
    });

    if (actions && Array.isArray(actions)) {
      await this.prisma.integrationAction.deleteMany({
        where: { integrationTypeId: existingIntegrationType.id },
      });

      for (const actionData of actions) {
        await this.prisma.integrationAction.create({
          data: {
            name: actionData.name,
            description: actionData.description || null,
            params: actionData.params || {},
            script: actionData.script || null,
            code: actionData.code || null,
            integrationTypeId: existingIntegrationType.id,
            updatedByUserId,
            updatedAt: new Date(),
          } as any,
        });
      }
    }

    return updatedIntegrationType;
  }

  async remove(id: number) {
    const existingIntegrationType =
      await this.prisma.integrationType.findUnique({
        where: { id },
      });

    if (!existingIntegrationType) {
      throw new NotFoundException(`Integration type with ID ${id} not found`);
    }

    await this.prisma.integrationAction.deleteMany({
      where: { integrationTypeId: id },
    });

    const deletedIntegrationType = await this.prisma.integrationType.delete({
      where: { id },
    });

    return { deletedRow: deletedIntegrationType };
  }

  async getActions(integrationTypeId: number) {
    const integrationType = await this.prisma.integrationType.findUnique({
      where: { id: integrationTypeId },
    });

    if (!integrationType) {
      throw new NotFoundException(
        `Integration type with ID ${integrationTypeId} not found`,
      );
    }

    return this.prisma.integrationAction.findMany({
      where: { integrationTypeId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createAction(integrationTypeId: number, createActionDto: any) {
    const integrationType = await this.prisma.integrationType.findUnique({
      where: { id: integrationTypeId },
    });

    if (!integrationType) {
      throw new NotFoundException(
        `Integration type with ID ${integrationTypeId} not found`,
      );
    }

    return this.prisma.integrationAction.create({
      data: {
        ...createActionDto,
        integrationTypeId,
      },
    });
  }

  async updateAction(
    integrationTypeId: number,
    actionId: number,
    updateActionDto: any,
  ) {
    const action = await this.prisma.integrationAction.findFirst({
      where: { id: actionId, integrationTypeId },
    });

    if (!action) {
      throw new NotFoundException(
        `Action with ID ${actionId} not found for integration type ${integrationTypeId}`,
      );
    }

    return this.prisma.integrationAction.update({
      where: { id: actionId },
      data: updateActionDto,
    });
  }

  async removeAction(integrationTypeId: number, actionId: number) {
    const action = await this.prisma.integrationAction.findFirst({
      where: { id: actionId, integrationTypeId },
    });

    if (!action) {
      throw new NotFoundException(
        `Action with ID ${actionId} not found for integration type ${integrationTypeId}`,
      );
    }

    return this.prisma.integrationAction.delete({
      where: { id: actionId },
    });
  }
  async getFields(integrationTypeCode: string, integrationActionCode: string) {
    const integrationType = await this.prisma.integrationType.findFirst({
      where: { code: integrationTypeCode },
      include: {
        integrationAction: {
          where: { code: integrationActionCode },
        },
        integration: {
          include: {
            integrationConnection: true,
          },
        },
      },
    });
    return integrationType;
  }

  async getAllIntegrationTypes() {
    const integrationTypes = await this.prisma.integrationType.findMany({
      where: {
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      include: {
        integrationAction: {
          where: { deletedAt: null },
        },
      },
    });

    return {
      data: integrationTypes,
      totalCount: integrationTypes.length,
    };
  }
}
