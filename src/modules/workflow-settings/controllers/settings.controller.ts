import { Body, Controller, Get, Put } from '@nestjs/common';
import { SettingsService } from '../services/settings.service';
import { UpdateSettingsDto } from '../dto/settings.dto';

@Controller()
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  async getSettings() {
    return this.settingsService.getSettings();
  }

  @Put()
  async updateSettings(@Body() body: UpdateSettingsDto) {
    return await this.settingsService.updateSettings({
      data: body,
    });
  }

  @Put('sync')
  async syncSettings() {
    return await this.settingsService.syncSettings();
  }
}
