import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateSettingsDto, UpdateSettingsDto } from '../dto/settings.dto';
import { SettingsCode } from '../types';

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly logger = new Logger(SettingsService.name);

  async checkSetupComplete() {
    const firstInternalUser = await this.prisma.user.findFirst({});
    if (!firstInternalUser) {
      return { setupComplete: false };
    }
    return { setupComplete: true };
  }

  async checkStartToken(token: string) {
    const settings = await this.prisma.settings.findFirst({
      where: { code: SettingsCode.START_TOKEN },
    });
    const isValid = settings?.value === token;

    return { valid: isValid || false };
  }

  async getStartToken() {
    const startToken = await this.prisma.settings.findFirst({
      where: { code: SettingsCode.START_TOKEN },
    });
    return { startToken };
  }
}
