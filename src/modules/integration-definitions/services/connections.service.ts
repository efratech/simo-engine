import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { SpaceType } from '@prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateConnectionDto } from '../../integration-definitions/dto/create-connection.dto';
import { QueryConnectionsDto } from '../../integration-definitions/dto/query-connections.dto';
import encrypt from 'src/common/helpers/encrypt';
import decrypt from 'src/common/helpers/decrypt';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';
import { AttachmentsService } from 'src/modules/attachments/services/attachments.service';
import { GroupCode, RefCode } from 'src/common/constants/workflow';
import { v4 as uuidv4 } from 'uuid';
import * as nodemailer from 'nodemailer';

@Injectable()
export class ConnectionsService {
  constructor(
    private prisma: PrismaService,
    public apiJwt: ApiJwtService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  private isPasswordField(fieldConfig: any): boolean {
    return (
      fieldConfig &&
      typeof fieldConfig === 'object' &&
      fieldConfig.isPassword === true
    );
  }

  private isFileField(
    value: any,
  ): value is { name: string; type: string; size: number; base64: string } {
    return (
      value &&
      typeof value === 'object' &&
      typeof value.name === 'string' &&
      typeof value.base64 === 'string'
    );
  }

  private async storeConnectionFiles(
    connectionData: Record<string, any>,
    connectionUuid: string,
    createdByUserId?: number,
  ): Promise<Record<string, any>> {
    const fileEntries = Object.entries(connectionData).filter(([, v]) =>
      this.isFileField(v),
    );
    if (fileEntries.length === 0) return connectionData;

    const space = await this.prisma.space.findFirst({
      where: { code: GroupCode.Integration, type: SpaceType.SYSTEM },
    });

    if (!space) {
      throw new InternalServerErrorException(
        'Integration system space not found, file storage is not configured',
      );
    }

    const user = { id: createdByUserId ?? 1 };
    const result = { ...connectionData };

    await this.prisma.$transaction(async (tx) => {
      for (const [key, fileField] of fileEntries) {
        const buffer = Buffer.from(fileField.base64, 'base64');
        const { fileId } = await this.attachmentsService.storeFile({
          tx,
          fileName: fileField.name,
          buffer,
          spaceId: space.id,
          user,
          options: { refUuid: connectionUuid, refCode: RefCode.Integration },
        });

        result[key] = {
          name: fileField.name,
          type: fileField.type,
          size: fileField.size,
          fileId,
        };
      }
    });

    return result;
  }

  async findAll(query: QueryConnectionsDto) {
    const { page, rowsPerPage, search, paginated, integrationId } = query;

    if (!paginated && (page === undefined || rowsPerPage === undefined)) {
      throw new BadRequestException("'page' and 'rowsPerPage' is required");
    }

    const where: any = {};

    if (search && search.trim() !== '') {
      where.OR = [
        {
          name: { contains: search, mode: 'insensitive' },
        },
        {
          integration: {
            is: { name: { contains: search, mode: 'insensitive' } },
          },
        },
      ];
    }

    if (integrationId && Number(integrationId) > 0) {
      where.integrationId = Number(integrationId);
    }

    const [data, totalCount] = await Promise.all([
      this.prisma.integrationConnection.findMany({
        skip:
          !paginated && rowsPerPage !== undefined
            ? ((page ?? 1) - 1) * rowsPerPage
            : undefined,
        take: !paginated && rowsPerPage !== undefined ? rowsPerPage : undefined,
        where,
        include: {
          integration: {
            select: {
              id: true,
              name: true,
              integrationType: {
                select: { id: true, name: true, type: true },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.integrationConnection.count({ where }),
    ]);

    return { data, totalCount };
  }

  async findOne(id: number) {
    const connection = await this.prisma.integrationConnection.findUnique({
      where: { id },
      include: {
        integration: {
          include: {
            integrationType: {
              include: {
                integrationAction: true,
              },
            },
          },
        },
      },
    });

    if (!connection) {
      throw new NotFoundException(`Connection with ID ${id} not found`);
    }

    const connectionData = connection.connectionData as Record<string, any>;
    let processedConnectionData = { ...connectionData };

    const integrationType = connection.integration.integrationType;
    // if (integrationType?.connectionFields) {
    //   const connectionFieldsConfig =
    //     integrationType.connectionFields as Record<string, any>;

    //   Object.keys(processedConnectionData).forEach((key) => {
    //     const fieldConfig = connectionFieldsConfig[key];
    //     if (this.isPasswordField(fieldConfig)) {
    //       delete processedConnectionData[key];
    //     }
    //   });
    // }
    const normalizedConnectionData = Object.fromEntries(
      Object.entries(processedConnectionData).map(([key, value]) => {
        const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
        return [camelKey, value];
      }),
    );

    return { ...connection, connectionData: normalizedConnectionData };
  }
  async findOneByUuid(uuid: string) {
    const connection = await this.prisma.integrationConnection.findUnique({
      where: { uuid },
      include: {
        integration: {
          include: {
            integrationType: {
              include: {
                integrationAction: true,
              },
            },
          },
        },
      },
    });

    if (!connection) {
      throw new NotFoundException(`Connection with uuid ${uuid} not found`);
    }

    const connectionData = connection.connectionData as Record<string, any>;
    let processedConnectionData = { ...connectionData };

    const normalizedConnectionData = Object.fromEntries(
      Object.entries(processedConnectionData).map(([key, value]) => {
        const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
        return [camelKey, value];
      }),
    );

    return { ...connection, connectionData: normalizedConnectionData };
  }

  async create(createConnectionDto: CreateConnectionDto) {
    function normalizeKey(key: string): string {
      return key.replace(/([A-Z])/g, '_$1').toLowerCase();
    }
    const { integrationId, connectionData, status } = createConnectionDto;

    if (!integrationId) {
      throw new BadRequestException('integrationId is required');
    }

    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
      include: { integrationType: true },
    });

    if (!integration) {
      throw new NotFoundException(
        `Integration with ID ${integrationId} not found`,
      );
    }

    if (!integration.integrationType?.active) {
      throw new BadRequestException('Integration type is not active');
    }

    const connectionFields =
      (integration.integrationType?.connectionFields as Record<string, any>) ||
      {};

    const normalizedConnectionData = Object.fromEntries(
      Object.entries(connectionData).map(([key, value]) => [
        normalizeKey(key),
        value,
      ]),
    );

    const processedConnectionData: any = {};

    Object.entries(connectionFields).forEach(([fieldKey, fieldConfig]) => {
      const normalizedKey = normalizeKey(fieldKey);
      const formValue = normalizedConnectionData[normalizedKey];

      if (formValue !== undefined && formValue !== null && formValue !== '') {
        if (this.isPasswordField(fieldConfig)) {
          processedConnectionData[fieldKey] = encrypt(formValue as any);
        } else {
          processedConnectionData[fieldKey] = formValue;
        }
      } else if (
        fieldConfig &&
        typeof fieldConfig === 'object' &&
        fieldConfig.defaultValue !== undefined
      ) {
        processedConnectionData[fieldKey] = fieldConfig.defaultValue;
      }
    });

    const connectionUuid = uuidv4();
    const finalConnectionData = await this.storeConnectionFiles(
      processedConnectionData,
      connectionUuid,
      createConnectionDto.createdByUserId,
    );

    return this.prisma.integrationConnection.create({
      data: {
        uuid: connectionUuid,
        integrationId,
        name: connectionData.name,
        status: status,
        connectionData: finalConnectionData,
      } as any,
      include: {
        integration: {
          select: {
            id: true,
            name: true,
            integrationType: { select: { id: true, name: true, type: true } },
          },
        },
      },
    });
  }

  async update(id: number, updateDto: any) {
    const { integrationId, name, status, ...formData } = updateDto;

    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
      include: {
        integrationType: {
          select: { connectionFields: true, name: true, active: true },
        },
      },
    });

    if (!integration) {
      throw new NotFoundException(
        `Integration with ID ${integrationId} not found`,
      );
    }

    if (!integration.integrationType?.active) {
      throw new BadRequestException('Integration type is not active');
    }

    const connectionDataConfig =
      (integration.integrationType?.connectionFields as Record<string, any>) ||
      {};

    let connectionData: any = {};

    if (
      connectionDataConfig &&
      typeof connectionDataConfig === 'object' &&
      !Array.isArray(connectionDataConfig)
    ) {
      Object.keys(connectionDataConfig).forEach((key) => {
        const fieldConfig = connectionDataConfig[key];
        const formValue = formData[key];

        if (formValue !== undefined && formValue !== null && formValue !== '') {
          if (fieldConfig?.isPassword === true) {
            connectionData[key] = encrypt(formValue);
          } else {
            connectionData[key] = formValue;
          }
        } else if (
          fieldConfig &&
          typeof fieldConfig === 'object' &&
          fieldConfig.defaultValue !== undefined
        ) {
          connectionData[key] = fieldConfig.defaultValue;
        }
      });
    }

    if (formData.userData && !connectionData.userData) {
      connectionData.userData = formData.userData;
    }

    const existing = await this.prisma.integrationConnection.findUnique({
      where: { id },
      select: { uuid: true },
    });

    const connectionUuid = existing?.uuid ?? uuidv4();
    const finalConnectionData = await this.storeConnectionFiles(
      connectionData,
      connectionUuid,
      updateDto.updatedByUserId,
    );

    return this.prisma.integrationConnection.update({
      where: { id },
      data: {
        integrationId,
        ...(name !== undefined && { name }),
        ...(status !== undefined && { status }),
        connectionData: finalConnectionData,
        updatedAt: new Date(),
        updatedByUserId: updateDto.updatedByUserId,
      },
    });
  }

  async updateByUuid(uuid: string, updateDto: any) {
    const { integrationId, name, status, ...formData } = updateDto;

    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
      include: {
        integrationType: {
          select: { connectionFields: true, name: true, active: true },
        },
      },
    });

    if (!integration) {
      throw new NotFoundException(
        `Integration with ID ${integrationId} not found`,
      );
    }

    if (!integration.integrationType?.active) {
      throw new BadRequestException('Integration type is not active');
    }

    const connectionDataConfig =
      (integration.integrationType?.connectionFields as Record<string, any>) ||
      {};

    let connectionData: any = {};

    if (
      connectionDataConfig &&
      typeof connectionDataConfig === 'object' &&
      !Array.isArray(connectionDataConfig)
    ) {
      Object.keys(connectionDataConfig).forEach((key) => {
        const fieldConfig = connectionDataConfig[key];
        const formValue = formData[key];

        if (formValue !== undefined && formValue !== null && formValue !== '') {
          if (fieldConfig?.isPassword === true) {
            connectionData[key] = encrypt(formValue);
          } else {
            connectionData[key] = formValue;
          }
        } else if (
          fieldConfig &&
          typeof fieldConfig === 'object' &&
          fieldConfig.defaultValue !== undefined
        ) {
          connectionData[key] = fieldConfig.defaultValue;
        }
      });
    }

    if (formData.userData && !connectionData.userData) {
      connectionData.userData = formData.userData;
    }

    const finalConnectionData = await this.storeConnectionFiles(
      connectionData,
      uuid,
      updateDto.updatedByUserId,
    );

    return this.prisma.integrationConnection.update({
      where: { uuid },
      data: {
        integrationId,
        ...(name !== undefined && { name }),
        ...(status !== undefined && { status }),
        connectionData: finalConnectionData,
        updatedAt: new Date(),
        updatedByUserId: updateDto.updatedByUserId,
      },
    });
  }
  async remove(id: number) {
    const existing = await this.prisma.integrationConnection.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Connection with ID ${id} not found`);
    }

    return this.prisma.integrationConnection.delete({ where: { id } });
  }

  async disconnect(id: number, updatedByUserId?: number) {
    const existingConnection =
      await this.prisma.integrationConnection.findUnique({
        where: { id },
      });

    if (!existingConnection) {
      throw new NotFoundException(`Connection with ID ${id} not found`);
    }

    return this.prisma.integrationConnection.update({
      where: { id },
      data: {
        status: false,
        ...(updatedByUserId !== undefined && { updatedByUserId }),
        updatedAt: new Date(),
      },
      include: {
        integration: {
          select: {
            id: true,
            name: true,
            integrationType: { select: { id: true, name: true, type: true } },
          },
        },
      },
    });
  }

  async getConnectionFields(integrationId: number) {
    if (!integrationId || isNaN(integrationId)) {
      throw new BadRequestException('Invalid integration ID');
    }

    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
      include: {
        integrationType: {
          select: {
            connectionFields: true,
            name: true,
          },
        },
      },
    });

    if (!integration || !integration.integrationType) {
      return {
        connectionData: null,
      };
    }

    return {
      connectionData: integration.integrationType.connectionFields || null,
      integrationName: integration.name,
      integrationTypeName: integration.integrationType.name,
    };
  }

  async decryptField(fieldName: string, uuid: string) {
    function toSnakeCase(key: string): string {
      return key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
    }

    if (!uuid || uuid === 'undefined') {
      throw new BadRequestException(
        'Connection ID is required and must be a valid UUID',
      );
    }
    if (!fieldName) {
      throw new BadRequestException('Field name is required');
    }

    const connection = await this.prisma.integrationConnection.findUnique({
      where: { uuid: uuid },
      include: {
        integration: {
          include: {
            integrationType: {
              select: { connectionFields: true, name: true, active: true },
            },
          },
        },
      },
    });

    if (!connection) {
      throw new NotFoundException(`Connection with ID ${uuid} not found`);
    }

    if (!connection.integration?.integrationType?.active) {
      throw new ForbiddenException('Integration type is not active');
    }

    const connectionData = connection.connectionData as Record<string, any>;
    if (!connectionData) {
      throw new NotFoundException(`No connection data found`);
    }

    const snakeCaseField = toSnakeCase(fieldName);
    const possibleKeys = [fieldName, snakeCaseField];
    const existingKey = possibleKeys.find((key) => key in connectionData);

    if (!existingKey) {
      throw new NotFoundException(
        `Field "${fieldName}" not found in connection data (checked: ${possibleKeys.join(
          ', ',
        )})`,
      );
    }

    const connectionDataConfig =
      (connection.integration.integrationType.connectionFields as Record<
        string,
        any
      >) || {};

    const fieldConfig =
      connectionDataConfig[existingKey] || connectionDataConfig[snakeCaseField];

    if (!this.isPasswordField(fieldConfig)) {
      throw new BadRequestException(
        `Field "${fieldName}" is not marked as encrypted`,
      );
    }

    const encryptedValue = connectionData[existingKey];
    if (!encryptedValue) {
      throw new NotFoundException(
        `No encrypted value found for field "${fieldName}"`,
      );
    }

    try {
      const decryptedValue = decrypt(encryptedValue);
      return { fieldName: existingKey, value: decryptedValue };
    } catch (err) {
      console.error(`Failed to decrypt field ${fieldName}:`, err);
      throw new BadRequestException('Failed to decrypt field');
    }
  }

  async testSmtpConnection(dto: any) {
    const { hostName, port, userName, password } = dto;

    if (/^\d+$/.test(hostName)) {
      throw new BadRequestException(
        'Invalid hostname. Hostname cannot be only numbers.',
      );
    }

    const allowedPorts = [465, 587, 25];
    if (!allowedPorts.includes(port)) {
      throw new BadRequestException(
        `Invalid port. Supported ports are ${allowedPorts.join(', ')}.`,
      );
    }

    const transporter = nodemailer.createTransport({
      host: hostName,
      port,
      secure: port === 465,
      auth: {
        user: userName,
        pass: password,
      },
    });

    await transporter.verify();

    return { success: true };
  }
}
