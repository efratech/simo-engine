import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateIntegrationDto } from '../../integration-definitions/dto/create-integration.dto';
import { UpdateIntegrationDto } from '../../integration-definitions/dto/update-integration.dto';
import { QueryIntegrationsDto } from '../../integration-definitions/dto/query-integrations.dto';
import decrypt from 'src/common/helpers/decrypt';
import { ForbiddenException } from '@nestjs/common';

import encrypt from 'src/common/helpers/encrypt';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';

@Injectable()
export class IntegrationsService {
  constructor(
    private prisma: PrismaService,
    public apiJwt: ApiJwtService,
  ) {}

  async findAll(query: QueryIntegrationsDto) {
    const {
      page,
      rowsPerPage,
      search,
      paginated,
      includeDeleted,
      onlyDeleted,
      integrationTypeId,
    } = query;

    if (!paginated && (!page || !rowsPerPage)) {
      throw new BadRequestException("'page' and 'rowsPerPage' is required");
    }

    const where = {
      ...(search && {
        name: { contains: search, mode: 'insensitive' as const },
      }),
      ...(integrationTypeId && {
        integrationTypeId: Number(integrationTypeId),
      }),
      ...(!includeDeleted && { deletedAt: onlyDeleted ? { not: null } : null }),
    };

    const [data, totalCount] = await Promise.all([
      this.prisma.integration.findMany({
        ...(!paginated && {
          skip: ((page ?? 1) - 1) * (rowsPerPage ?? 10),
          take: rowsPerPage ?? 10,
        }),
        where,
        include: {
          integrationType: { select: { name: true, id: true } },
          integrationConnection: { select: { id: true, uuid: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.integration.count({ where }),
    ]);

    return { data, totalCount };
  }

  async findOne(id: number) {
    const integration = await this.prisma.integration.findUnique({
      where: { id },
      include: {
        integrationType: true,
        integrationConnection: true,
        integrationHistory: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });

    if (!integration) {
      throw new NotFoundException(`Integration with ID ${id} not found`);
    }

    const raw = (integration.integrationData || {}) as Record<string, any>;
    const integrationFieldsConfig = (integration.integrationType
      ?.integrationFields || {}) as Record<string, any>;

    const safeIntegrationData: Record<string, any> = {};
    for (const [key, value] of Object.entries(raw)) {
      const fieldConfig = integrationFieldsConfig[key];
      if (this.isPasswordField(fieldConfig)) {
        safeIntegrationData[key] = { ...fieldConfig, hasSecret: !!value };
      } else {
        safeIntegrationData[key] = value;
      }
    }

    return {
      ...integration,
      integrationData: safeIntegrationData,
    };
  }

  private isPasswordField(fieldData: any): boolean {
    return (
      fieldData &&
      typeof fieldData === 'object' &&
      fieldData.isPassword === true
    );
  }

  private processIntegrationData(
    rawData: Record<string, any> | null,
    integrationFields: Record<string, any> | null,
  ): Record<string, any> | null {
    if (!rawData || !integrationFields) return rawData;

    const processed = { ...rawData };

    Object.keys(processed).forEach((key) => {
      const fieldValue = processed[key];
      const fieldConfig = integrationFields[key];

      if (this.isPasswordField(fieldConfig) && fieldValue) {
        try {
          if (typeof fieldValue === 'string') {
            processed[key] = encrypt(fieldValue);
          } else if (
            typeof fieldValue === 'object' &&
            fieldValue.defaultValue
          ) {
            processed[key] = encrypt(fieldValue.defaultValue);
          }
        } catch (error) {
          console.error(`Failed to encrypt field ${key}:`, error);
        }
      }
    });

    return processed;
  }

  async create(createIntegrationDto: CreateIntegrationDto) {
    const { createdByUserId, integrationTypeId, integrationData, ...rest } =
      createIntegrationDto;

    const integrationType = await this.prisma.integrationType.findUnique({
      where: { id: integrationTypeId },
    });

    if (!integrationType) {
      throw new NotFoundException(
        `Integration type with ID ${integrationTypeId} not found`,
      );
    }
    if (!integrationType.active) {
      throw new BadRequestException('Integration Type is not active');
    }

    const processedIntegrationData = this.processIntegrationData(
      integrationData,
      integrationType.integrationFields as Record<string, any>,
    );

    return this.prisma.integration.create({
      data: {
        ...rest,
        integrationData: processedIntegrationData ?? undefined,
        integrationTypeId,
        createdByUserId,
      } as any,
      include: {
        integrationType: { select: { name: true, id: true } },
      },
    });
  }

  async update(id: number, updateIntegrationDto: UpdateIntegrationDto) {
    const existingIntegration = await this.prisma.integration.findUnique({
      where: { id },
    });

    if (!existingIntegration) {
      throw new NotFoundException(`Integration with ID ${id} not found`);
    }

    const { updatedByUserId, integrationData, ...rest } = updateIntegrationDto;

    let processedIntegrationData = integrationData;
    if (integrationData) {
      const integrationType = await this.prisma.integrationType.findUnique({
        where: { id: existingIntegration.integrationTypeId },
      });

      processedIntegrationData = this.processIntegrationData(
        integrationData,
        integrationType?.integrationFields as Record<string, any>,
      );
    }

    return this.prisma.integration.update({
      where: { id },
      data: {
        ...rest,
        ...(processedIntegrationData !== undefined && {
          integrationData: processedIntegrationData,
        }),
        updatedByUserId,
        updatedAt: new Date(),
      },
      include: {
        integrationType: { select: { name: true, id: true } },
      },
    });
  }

  async remove(id: number) {
    const existingIntegration = await this.prisma.integration.findUnique({
      where: { id },
    });

    if (!existingIntegration) {
      throw new NotFoundException(`Integration with ID ${id} not found`);
    }

    return this.prisma.integration.delete({ where: { id } });
  }

  async decryptField(fieldName: string, uuid: string) {
    if (!fieldName) {
      throw new BadRequestException('Field name is required');
    }

    const integration = await this.prisma.integration.findUnique({
      where: { uuid },
      include: {
        integrationType: {
          select: { integrationFields: true, name: true, active: true },
        },
      },
    });

    if (!integration) {
      throw new NotFoundException(`Integration with ID ${uuid} not found`);
    }

    if (!integration.integrationType?.active) {
      throw new ForbiddenException('Integration type is not active');
    }

    const integrationData = (integration.integrationData || {}) as Record<
      string,
      any
    >;
    if (!integrationData || !integrationData[fieldName]) {
      throw new NotFoundException(
        `Field ${fieldName} not found in integration`,
      );
    }

    const integrationFieldsConfig = integration.integrationType
      ?.integrationFields as Record<string, any>;
    if (!integrationFieldsConfig) {
      throw new NotFoundException('Integration fields configuration not found');
    }

    const fieldConfig = integrationFieldsConfig[fieldName];
    if (!fieldConfig?.isPassword) {
      throw new BadRequestException(`Field ${fieldName} is not encrypted`);
    }

    const fieldData = integrationData[fieldName];
    const encryptedValue =
      typeof fieldData === 'string' ? fieldData : fieldData?.defaultValue;

    if (!encryptedValue) {
      throw new NotFoundException(
        `No encrypted value found for field ${fieldName}`,
      );
    }

    let decryptedValue: string;
    try {
      decryptedValue = decrypt(encryptedValue);
    } catch (error) {
      console.error(`Failed to decrypt field ${fieldName}:`, error);
      throw new BadRequestException(`Failed to decrypt field ${fieldName}`);
    }

    return { fieldName, value: decryptedValue };
  }

  async getIntegrationFields(integrationTypeId: number) {
    if (isNaN(integrationTypeId)) {
      throw new BadRequestException('Invalid integration type ID');
    }

    const integrationType = await this.prisma.integrationType.findUnique({
      where: { id: integrationTypeId },
      select: {
        integrationFields: true,
        name: true,
        active: true,
      },
    });

    if (!integrationType) {
      return { integrationFields: null };
    }

    if (!integrationType.active) {
      throw new BadRequestException('Integration type is not active');
    }

    return {
      integrationFields: integrationType.integrationFields || null,
      integrationTypeName: integrationType.name,
    };
  }

  async getConnections(integrationId: number) {
    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
    });

    if (!integration) {
      throw new NotFoundException(
        `Integration with ID ${integrationId} not found`,
      );
    }

    return this.prisma.integrationConnection.findMany({
      where: { integrationId },
      orderBy: { createdAt: 'desc' },
      include: { integration: true },
    });
  }

  async createConnection(integrationId: number, createConnectionDto: any) {
    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
    });

    if (!integration) {
      throw new NotFoundException(
        `Integration with ID ${integrationId} not found`,
      );
    }

    return this.prisma.integrationConnection.create({
      data: {
        ...createConnectionDto,
        integrationId,
      },
    });
  }

  async getHistory(integrationId: number, query: any) {
    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
    });

    if (!integration) {
      throw new NotFoundException(
        `Integration with ID ${integrationId} not found`,
      );
    }

    const { page = 1, limit = 50 } = query;

    return this.prisma.integrationHistory.findMany({
      where: { integrationId },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        integrationAction: { select: { name: true } },
        integrationConnection: { select: { id: true, uuid: true } },
      },
    });
  }
}
