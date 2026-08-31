import { Controller, Post, Get, Body } from '@nestjs/common';
import { ReceiveTaskEventsService } from '../services/receive-task-events.service';
import { CreateReceiveTaskDto } from '../dto/receive-task-events';

@Controller('receive-task')
export class ReceiveTaskEventsController {
  constructor(
    private readonly receiveTaskEventService: ReceiveTaskEventsService,
  ) {}

  @Post()
  async createReceiveTask(@Body() body: CreateReceiveTaskDto) {
    return this.receiveTaskEventService.createEventReceiveTask(body);
  }
  @Get()
  async getReceiveTask() {
    return this.receiveTaskEventService.getEventReceiveTasks();
  }
}
