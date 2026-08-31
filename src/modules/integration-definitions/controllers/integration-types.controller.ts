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
  HttpException,
} from '@nestjs/common';
import { IntegrationTypesService } from '../services/integration-types.service';
import { UpdateIntegrationTypeDto } from '../dto/update-integration-type.dto';
import { QueryIntegrationTypesDto } from '../dto/query-integration-types.dto';

@Controller('integration-types')
export class IntegrationTypesController {
  constructor(
    private readonly integrationTypesService: IntegrationTypesService,
  ) {}

  @Get('status-check')
  async statusCheck() {
    try {
      const status = await this.integrationTypesService.getStatus();
      return { ...status };
    } catch (error) {
      throw new HttpException(
        { error: 'Failed to check status', details: error.message },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get()
  async findAll(@Query() query: QueryIntegrationTypesDto) {
    return this.integrationTypesService.findAll(query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.integrationTypesService.findOne(+id);
  }

  @Post('create-integrationType')
  @HttpCode(HttpStatus.CREATED)
  async createIntegrationType(
    @Body() createIntegrationTypeDto: { data: any; userId: number },
  ) {
    return this.integrationTypesService.createIntegrationType(
      createIntegrationTypeDto.data,
      createIntegrationTypeDto.userId,
    );
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() updateIntegrationTypeDto: UpdateIntegrationTypeDto,
  ) {
    return this.integrationTypesService.update(+id, updateIntegrationTypeDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    return this.integrationTypesService.remove(+id);
  }

  @Get(':id/actions')
  async getActions(@Param('id') id: string) {
    return this.integrationTypesService.getActions(+id);
  }

  @Post(':id/actions')
  @HttpCode(HttpStatus.CREATED)
  async createAction(@Param('id') id: string, @Body() createActionDto: any) {
    return this.integrationTypesService.createAction(+id, createActionDto);
  }

  @Put(':id/actions/:actionId')
  async updateAction(
    @Param('id') id: string,
    @Param('actionId') actionId: string,
    @Body() updateActionDto: any,
  ) {
    return this.integrationTypesService.updateAction(
      +id,
      +actionId,
      updateActionDto,
    );
  }

  @Delete(':id/actions/:actionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeAction(
    @Param('id') id: string,
    @Param('actionId') actionId: string,
  ) {
    return this.integrationTypesService.removeAction(+id, +actionId);
  }

  @Post('getFields')
  async getFields(
    @Body()
    body: {
      integrationTypeCode: string;
      integrationActionCode: string;
    },
  ) {
    return this.integrationTypesService.getFields(
      body.integrationTypeCode,
      body.integrationActionCode,
    );
  }

  @Post()
  async getAllIntegrationTypes() {
    return this.integrationTypesService.getAllIntegrationTypes();
  }

  @Put('code/:code')
  async updateByCode(
    @Param('code') code: string,
    @Body() updateIntegrationTypeDto: UpdateIntegrationTypeDto,
  ) {
    return this.integrationTypesService.updateByCode(
      code,
      updateIntegrationTypeDto,
    );
  }
}
