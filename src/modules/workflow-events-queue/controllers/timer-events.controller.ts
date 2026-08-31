import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Delete,
  Put,
} from '@nestjs/common';
import { TimerEventsService } from '../services/timer-events.service';
import {
  GetTimerByIdDto,
  GetTimerByWorkflowIdDto,
  DeleteTimerDto,
  UpdateTimerDto,
} from '../dto/timer-events.dto';
import { WorkflowEventTimerType } from 'src/common/constants/workflow';
import { WorkflowEventTimer } from '@prisma/client';

@Controller('timers')
export class TimerEventsController {
  constructor(private readonly timerEventService: TimerEventsService) {}

  //timer events
  @Get()
  async getAllTimers() {
    return this.timerEventService.getAllTimers();
  }

  @Get('workflow/:workflowId')
  async getTimerByWorkflowId(@Param() params: GetTimerByWorkflowIdDto) {
    return this.timerEventService.getTimerByWorkflowId(params.workflowId);
  }

  @Post('workflow/:workflowId')
  async createTimer(
    @Param('workflowId') workflowId: number,
    @Body() timerData: Partial<WorkflowEventTimer>,
  ) {
    return this.timerEventService.createTimer({
      workflowId: Number(workflowId),
      timerData,
    });
  }

  @Delete('workflow/:workflowId')
  async deleteTimer(@Param() params: DeleteTimerDto) {
    return this.timerEventService.deleteTimer(params.workflowId);
  }

  @Get(':timerId')
  async getTimerById(@Param() params: GetTimerByIdDto) {
    return this.timerEventService.getTimerById(params.timerId);
  }

  @Put(':timerId')
  async updateTimer(
    @Param() params: UpdateTimerDto,
    @Body()
    payload: { type: WorkflowEventTimerType; value: string; active: boolean },
  ) {
    return this.timerEventService.updateTimer({
      timerId: params.timerId,
      ...payload,
    });
  }
}
