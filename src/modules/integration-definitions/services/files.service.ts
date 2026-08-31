import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateFileDto } from '../dto/create-file.dto';
import { UpdateFileDto } from '../dto/update-file.dto';

import * as yaml from 'js-yaml';
import { IntegrationTypesService } from './integration-types.service';
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    private prisma: PrismaService,
    private integrationTypesService: IntegrationTypesService,
  ) {}

  async findAll() {
    return this.prisma.integrationFile.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: number) {
    const file = await this.prisma.integrationFile.findUnique({
      where: { id },
    });

    if (!file) {
      throw new NotFoundException(`File with ID ${id} not found`);
    }

    return file;
  }

  async processYaml(body: any) {
    const { fileId } = body;

    if (!fileId) {
      throw new BadRequestException('fileId is required');
    }

    const file = await this.prisma.integrationFile.findUnique({
      where: { id: fileId },
    });

    if (!file) {
      throw new NotFoundException(`File with ID ${fileId} not found`);
    }

    const yamlString = Buffer.from(file.content).toString('utf8');

    let yamlData: any;
    try {
      yamlData = yaml.load(yamlString);
    } catch (err) {
      this.logger.error(
        ` Failed to parse YAML for file ${fileId}: ${err.message}`,
      );
      throw new BadRequestException('Invalid YAML format');
    }

    if (!yamlData?.integrationType?.name) {
      throw new BadRequestException(
        'Invalid YAML: integrationType.name required',
      );
    }

    const integrationType = {
      ...yamlData.integrationType,
      integrationFields: yamlData.integrationType.integrationFields || {},
      connectionFields: yamlData.integrationType.connectionFields || {},
      code: yamlData.integrationType.code || null,
      icon: yamlData.integrationType.icon || null,
      isDefault: yamlData.integrationType.isDefault ?? false,
      allowMultipleConnections:
        yamlData.integrationType.allowMultipleConnections ?? true,
      allowMultipleIntegrations:
        yamlData.integrationType.allowMultipleIntegrations ?? true,
    };

    const dependencies = yamlData.dependencies?.runtime || [];
    const actions = yamlData.actions || [];

    const processedData = { integrationType, dependencies, actions };

    const createdIntegrationType =
      await this.integrationTypesService.createIntegrationType(
        processedData,
        file.createdByUserId,
      );

    return createdIntegrationType;
  }

  async create(createFileDto: CreateFileDto) {
    if (!createFileDto.content || createFileDto.size === 0) {
      throw new BadRequestException('File content is required');
    }

    let contentBuffer: Buffer;
    if (typeof createFileDto.content === 'string') {
      contentBuffer = Buffer.from(createFileDto.content, 'base64');
    } else if (createFileDto.content instanceof Buffer) {
      contentBuffer = createFileDto.content;
    } else {
      throw new BadRequestException('Invalid file content type');
    }

    return this.prisma.integrationFile.create({
      data: {
        name: createFileDto.name,
        mimeType: createFileDto.mimeType,
        size: createFileDto.size,
        content: contentBuffer,
        createdByUserId: createFileDto.createdByUserId,
      } as any,
    });
  }

  async update(id: number, updateFileDto: UpdateFileDto) {
    const existing = await this.prisma.integrationFile.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`File with ID ${id} not found`);
    }

    return this.prisma.integrationFile.update({
      where: { id },
      data: {
        ...updateFileDto,
        updatedAt: new Date(),
      },
    });
  }

  async remove(id: number) {
    const existing = await this.prisma.integrationFile.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`File with ID ${id} not found`);
    }

    return this.prisma.integrationFile.delete({ where: { id } });
  }
}
