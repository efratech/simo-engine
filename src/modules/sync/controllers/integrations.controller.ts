import { Body, Controller, Post } from '@nestjs/common';
import { IntegrationsSyncService } from '../services/integrations.service';
import { SyncIntegrationDto } from '../dto/integrations.dto';

@Controller('integrations')
export class IntegrationsSyncController {
  constructor(
    private readonly integrationsSyncService: IntegrationsSyncService,
  ) {}

  @Post()
  async syncIntegrations(@Body() dto: SyncIntegrationDto) {
    return await this.integrationsSyncService.syncIntegrations(dto);
  }
}
