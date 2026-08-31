import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { FileDto } from '../dto/files.dto';
import { getMessageStartEventTemplate } from 'src/common/bpmn/diagram-template';

@Injectable()
export class FilesService {
  constructor(private readonly prisma: PrismaService) {}

  async createFile(workflowFileDto: FileDto) {
    const { name, content } = workflowFileDto;
    const createdAt = new Date();
    const updatedAt = null;

    const result = await this.prisma.$queryRaw<
      {
        id: number;
        name: string;
        content: string;
        createdAt: Date;
        updatedAt: Date | null;
      }[]
    >`
      INSERT INTO "WorkflowFile" ("name", content, "createdAt", "updatedAt")
      VALUES (
        ${name},
        xmlparse(document ${content}::text),
        ${createdAt},
        ${updatedAt}
      )
      RETURNING id, name, content, "createdAt", "updatedAt"
    `;

    return result[0];
  }

  async updateFile(params: { id: number; workflowFileDto: FileDto }) {
    const { id, workflowFileDto } = params;
    const { name, content } = workflowFileDto;
    const updatedAt = new Date();

    const result = await this.prisma.$queryRaw<
      {
        id: number;
        name: string;
        content: string;
        createdAt: Date;
        updatedAt: Date | null;
      }[]
    >`
      UPDATE "WorkflowFile"
      SET name = ${name}, content = xmlparse(document ${content}::text), "updatedAt" = ${updatedAt}
      WHERE id = ${id}
      RETURNING id, name, content, "createdAt", "updatedAt"
    `;

    return result[0];
  }

  async getFileById(id: number | null) {
    const result = await this.prisma.$queryRaw<
      {
        id: number;
        name: string;
        content: string;
        createdAt: Date;
        updatedAt: Date | null;
      }[]
    >`
      SELECT id, name, content, "createdAt", "updatedAt"
      FROM "WorkflowFile"
      WHERE id = ${id}
    `;

    return result[0];
  }

  async deleteFile(id: number) {
    const result = await this.prisma.$queryRaw<
      {
        id: number;
        name: string;
        content: string;
        createdAt: Date;
        updatedAt: Date | null;
      }[]
    >`
      DELETE FROM "WorkflowFile"
      WHERE id = ${id}
      RETURNING id, name, content, "createdAt", "updatedAt"
    `;

    return result[0];
  }

  async getDefaultTemplate(params: {
    workflowRef: string;
    defaultTemplateType: string;
  }) {
    const { workflowRef, defaultTemplateType } = params;

    const wf = await this.prisma.workflowRef.findFirst({
      where: {
        code: workflowRef,
      },
    });

    if (!wf) {
      throw new NotFoundException(
        `Workflow ref "${workflowRef}" is not available`,
      );
    }

    switch (defaultTemplateType) {
      case 'messageStartEvent':
        return getMessageStartEventTemplate({
          workflowRef: workflowRef,
        });

      default:
        return null;
    }
  }
}
