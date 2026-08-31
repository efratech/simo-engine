import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { UpdateSettingsDto } from '../dto/settings.dto';
import { WorkflowSettingsCodes } from 'src/common/constants/workflow';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings() {
    return await this.prisma.workflowSettings.findMany({
      orderBy: [{ id: 'asc' }],
    });
  }

  async updateSettings(params: { data: UpdateSettingsDto }) {
    const { code, value } = params.data;
    return this.prisma.workflowSettings.upsert({
      where: { code },
      create: {
        code,
        value: value ?? {},
      },
      update: {
        value: value,
      },
    });
  }

  async syncSettings() {
    const defaultSettings = [
      { code: WorkflowSettingsCodes.WORKFLOW_QUEUE_STATUS, value: 'running' },
    ];

    for (const setting of defaultSettings) {
      const existingSetting = await this.prisma.workflowSettings.findUnique({
        where: { code: setting.code },
      });

      if (!existingSetting) {
        await this.prisma.workflowSettings.upsert({
          where: { code: setting.code },
          create: setting,
          update: {},
        });
      }
    }
  }
}
