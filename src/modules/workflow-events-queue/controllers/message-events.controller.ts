import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Delete,
  Put,
} from '@nestjs/common';
import { MessageEventsService } from '../services/message-events.service';
import {
  CreateMessageDto,
  GetMessageByCodeDto,
  GetMessageByIdDto,
  GetMessagesByCodesDto,
} from '../dto/message-events.dto';
import { UpdateMessage } from '../types/message-events.types';

@Controller('messages')
export class MessageEventsController {
  constructor(private readonly messageEventService: MessageEventsService) {}

  //message events

  @Get('code/generate')
  async generateMessageCode() {
    return this.messageEventService.generateMessageCode();
  }

  @Get()
  async getAllMessages() {
    return this.messageEventService.getAllMessages();
  }

  @Get('code/:code')
  async getMessageByCode(@Param() params: GetMessageByCodeDto) {
    return this.messageEventService.getMessageByCode(params.code);
  }

  @Get(':messageId')
  async getMessageById(@Param() params: GetMessageByIdDto) {
    return this.messageEventService.getMessageById(params.messageId);
  }

  @Post('by-codes')
  async getMessagesByCodes(@Body() dto: GetMessagesByCodesDto) {
    return this.messageEventService.getMessagesByCodes(dto.codes);
  }

  @Post()
  async createMessage(@Body() createMessageDto: CreateMessageDto) {
    return this.messageEventService.createMessage({
      code: createMessageDto.code,
      workflowId: createMessageDto.workflowId,
      dataStructure: createMessageDto.dataStructure,
    });
  }

  @Put(':messageId')
  async updateMessage(
    @Param('messageId') messageId: number,
    @Body() updateMessageDto: UpdateMessage,
  ) {
    return this.messageEventService.updateMessage(messageId, updateMessageDto);
  }
}
