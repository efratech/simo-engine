import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  UseInterceptors,
} from '@nestjs/common';
import { ConnectionsService } from '../services/connections.service';
import { CreateConnectionDto } from '../dto/create-connection.dto';
import { UpdateConnectionDto } from '../dto/update-connection.dto';
import { QueryConnectionsDto } from '../dto/query-connections.dto';
import { AttachmentsInterceptor } from 'src/modules/attachments/interceptors/attachments.interceptor';

@Controller('connections')
export class ConnectionsController {
  constructor(private readonly connectionsService: ConnectionsService) {}

  @Get()
  async findAll(@Query() query: QueryConnectionsDto) {
    return this.connectionsService.findAll(query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.connectionsService.findOne(+id);
  }

  @Get('/uuid/:connectionUuid')
  async findOneByUuid(@Param('connectionUuid') uuid: string) {
    return this.connectionsService.findOneByUuid(uuid);
  }

  @Post('/test-smtp')
  @HttpCode(HttpStatus.OK)
  async testSmtpConnection(@Body() dto: any) {
    return this.connectionsService.testSmtpConnection(dto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(AttachmentsInterceptor)
  async create(@Body() createConnectionDto: CreateConnectionDto) {
    return this.connectionsService.create(createConnectionDto);
  }
   @Post('/decrypt')
  async decryptField(
    @Body('fieldName') fieldName: string,
    @Body('uuid') uuid: string,
  ) {
    return this.connectionsService.decryptField(fieldName, uuid);
  }

  @Post(':id/disconnect')
  async disconnect(
    @Param('id') id: string,
    @Body('updatedByUserId') updatedByUserId?: number,
  ) {
    return this.connectionsService.disconnect(+id, updatedByUserId);
  }

  @Put(':id')
  async update(@Param('id') id: string, @Body() updateConnectionDto: any) {
    return this.connectionsService.update(+id, updateConnectionDto);
  }

  @Put('/uuid/:connectionUuid')
  async updateByUuid(
    @Param('connectionUuid') uuid: string,
    @Body() updateConnectionDto: any,
  ) {
    return this.connectionsService.updateByUuid(uuid, updateConnectionDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    return this.connectionsService.remove(+id);
  }

  @Get('fields/:integrationId')
  async getConnectionFields(@Param('integrationId') integrationId: string) {
    return this.connectionsService.getConnectionFields(Number(integrationId));
  }

 


}
