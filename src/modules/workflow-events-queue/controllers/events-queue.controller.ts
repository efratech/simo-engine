import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Delete,
  Logger,
} from '@nestjs/common';
import { EventsQueueService } from '../services/events-queue.service';
import { GetQueueEventByIdDto, DeleteQueueEventDto } from '../dto/queue.dto';
import { WorkflowEventQueue } from '@prisma/client';

@Controller('queue')
export class EventsQueueController {
  private readonly logger = new Logger(EventsQueueController.name);

  constructor(private readonly eventQueueService: EventsQueueService) {}

  @Get()
  async getAllQueueEvents() {
    return this.eventQueueService.getAllQueueEvents();
  }

  @Get('fallback')
  async processQueueFallback() {
    try {
      await this.eventQueueService.processQueueFallback();
      return {
        success: true,
        message: 'Queue fallback processing completed',
      };
    } catch (error: any) {
      this.logger.error(` Queue fallback processing failed: ${error.message}`);
      return { success: false, message: 'Failed to process queue fallback' };
    }
  }

  @Get(':eventId')
  async getQueueEventById(@Param() params: GetQueueEventByIdDto) {
    return this.eventQueueService.getQueueEventById(params.eventId);
  }

  @Post()
  async createQueueEvent(@Body() payload: WorkflowEventQueue) {
    return this.eventQueueService.createQueueEvent(payload);
  }

  @Delete(':eventId')
  async deleteQueueEvent(@Param() params: DeleteQueueEventDto) {
    return this.eventQueueService.deleteQueueEvent(params.eventId);
  }
}
