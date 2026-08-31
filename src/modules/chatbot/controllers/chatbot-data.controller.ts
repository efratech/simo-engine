import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query } from '@nestjs/common';
import { ChatbotDataService } from '../services/chatbot-data.service';
import { QueryChatbotDto } from '../dto/query-chatbot.dto';

@Controller()
export class ChatbotDataController {
  constructor(private readonly service: ChatbotDataService) {}

  @Get('conversations')
  findConversations(@Query() query: QueryChatbotDto) {
    return this.service.findConversations(query);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.CREATED)
  createConversation(@Body() body: any) {
    return this.service.createConversation(body);
  }

  @Get('conversations/:id')
  findConversation(@Param('id') id: string) {
    return this.service.findConversation(+id);
  }

  @Put('conversations/:id')
  updateConversation(@Param('id') id: string, @Body() body: any) {
    return this.service.updateConversation(+id, body);
  }

  @Delete('conversations/:id')
  deleteConversation(@Param('id') id: string) {
    return this.service.deleteConversation(+id);
  }

  @Get('knowledgeBase')
  findKnowledgeBases(@Query() query: QueryChatbotDto) {
    return this.service.findKnowledgeBases(query);
  }

  @Post('knowledgeBase')
  @HttpCode(HttpStatus.CREATED)
  createKnowledgeBase(@Body() body: any) {
    return this.service.createKnowledgeBase(body);
  }

  @Get('knowledgeBase/:id')
  findKnowledgeBase(@Param('id') id: string) {
    return this.service.findKnowledgeBase(+id);
  }

  @Put('knowledgeBase/:id')
  updateKnowledgeBase(@Param('id') id: string, @Body() body: any) {
    return this.service.updateKnowledgeBase(+id, body);
  }

  @Delete('knowledgeBase/:id')
  deleteKnowledgeBase(@Param('id') id: string) {
    return this.service.deleteKnowledgeBase(+id);
  }

  @Get('questions')
  findQuestions(@Query() query: QueryChatbotDto) {
    return this.service.findQuestions(query);
  }

  @Post('questions')
  @HttpCode(HttpStatus.CREATED)
  createQuestion(@Body() body: any) {
    return this.service.createQuestion(body);
  }

  @Post('questions/:id/increment')
  incrementQuestion(@Param('id') id: string) {
    return this.service.incrementQuestion(+id);
  }

  @Get('questions/:id')
  findQuestion(@Param('id') id: string) {
    return this.service.findQuestion(+id);
  }

  @Put('questions/:id')
  updateQuestion(@Param('id') id: string, @Body() body: any) {
    return this.service.updateQuestion(+id, body);
  }

  @Delete('questions/:id')
  deleteQuestion(@Param('id') id: string) {
    return this.service.deleteQuestion(+id);
  }

  @Get('settings')
  getSettings(@Query('userId') userId?: string) {
    return this.service.getSettings(userId ? +userId : undefined);
  }

  @Post('settings')
  updateSettings(@Body() body: any) {
    return this.service.updateSettings(body, body.updatedByUserId ?? body.userId);
  }

  @Get('websites')
  findWebsites(@Query() query: QueryChatbotDto) {
    return this.service.findWebsites(query);
  }

  @Post('websites')
  @HttpCode(HttpStatus.CREATED)
  createWebsite(@Body() body: any) {
    return this.service.createWebsite(body);
  }

  @Get('websites/pages')
  findWebsitePages(@Query() query: QueryChatbotDto) {
    return this.service.findWebsitePages(query);
  }

  @Post('websites/pages')
  @HttpCode(HttpStatus.CREATED)
  createWebsitePage(@Body() body: any) {
    return this.service.createWebsitePage(body);
  }

  @Get('websites/pages/:id')
  findWebsitePage(@Param('id') id: string) {
    return this.service.findWebsitePage(+id);
  }

  @Put('websites/pages/:id')
  updateWebsitePage(@Param('id') id: string, @Body() body: any) {
    return this.service.updateWebsitePage(+id, body);
  }

  @Delete('websites/pages/:id')
  deleteWebsitePage(@Param('id') id: string) {
    return this.service.deleteWebsitePage(+id);
  }

  @Get('websites/:id')
  findWebsite(@Param('id') id: string) {
    return this.service.findWebsite(+id);
  }

  @Put('websites/:id')
  updateWebsite(@Param('id') id: string, @Body() body: any) {
    return this.service.updateWebsite(+id, body);
  }

  @Delete('websites/:id')
  deleteWebsite(@Param('id') id: string) {
    return this.service.deleteWebsite(+id);
  }
}
