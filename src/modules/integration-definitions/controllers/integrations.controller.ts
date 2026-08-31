import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { IntegrationsService } from '../services/integrations.service';
import { CreateIntegrationDto } from '../dto/create-integration.dto';
import { UpdateIntegrationDto } from '../dto/update-integration.dto';
import { QueryIntegrationsDto } from '../dto/query-integrations.dto';

@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get()
  async findAll(@Query() query: QueryIntegrationsDto) {
    return this.integrationsService.findAll(query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.integrationsService.findOne(+id);
  }

  @Post('create-integration')
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createIntegrationDto: CreateIntegrationDto) {
    return this.integrationsService.create(createIntegrationDto);
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() updateIntegrationDto: UpdateIntegrationDto,
  ) {
    return this.integrationsService.update(+id, updateIntegrationDto);
  }
  @Get(':id/integration-fields')
  async getIntegrationFields(@Param('id') id: string) {
    return this.integrationsService.getIntegrationFields(+id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    return this.integrationsService.remove(+id);
  }

  @Post('/decrypt-field')
  @HttpCode(HttpStatus.OK)
  async decryptField(
    @Body('fieldName') fieldName: string,
    @Body('uuid') uuid: string,
  ) {
    return this.integrationsService.decryptField(fieldName, uuid);
  }

  @Get(':id/connections')
  async getConnections(@Param('id') id: string) {
    return this.integrationsService.getConnections(+id);
  }

  @Post(':id/connections')
  @HttpCode(HttpStatus.CREATED)
  async createConnection(
    @Param('id') id: string,
    @Body() createConnectionDto: any,
  ) {
    return this.integrationsService.createConnection(+id, createConnectionDto);
  }

  @Get(':id/history')
  async getHistory(@Param('id') id: string, @Query() query: any) {
    return this.integrationsService.getHistory(+id, query);
  }
}
