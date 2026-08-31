import { Body, Controller, HttpException, HttpStatus, Post, Req } from '@nestjs/common';
import { Request } from 'express';
import { ChatbotOrchestratorService } from '../services/chatbot-orchestrator.service';
import { ChatbotOrchestratorMessageDto } from '../dto/orchestrator.dto';
import { getRequestMetadata } from '../helpers/request-metadata.helper';

@Controller('orchestrator')
export class ChatbotOrchestratorController {
  constructor(private readonly orchestratorService: ChatbotOrchestratorService) {}

  @Post()
  async processMessage(@Body() dto: ChatbotOrchestratorMessageDto, @Req() req: Request) {
    try {
      const requestMetadata = getRequestMetadata(req);
      return await this.orchestratorService.processMessage({
        ...dto,
        ip: dto.ip || requestMetadata.ip,
        browser: dto.browser || requestMetadata.browser,
        userAgentData: dto.userAgentData || requestMetadata.userAgentData,
      });
    } catch (error: any) {
      if (error.message === 'Invalid token') {
        throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
      }
      if (error.message?.includes('Missing') || error.message?.includes('required')) {
        throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
      }
      throw new HttpException(error.message || 'Internal server error', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
