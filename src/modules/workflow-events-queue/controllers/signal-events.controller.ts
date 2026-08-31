import {
  Controller,
  Post,
  Get,
  Param,
  Body,
  Delete,
  Put,
} from '@nestjs/common';
import { SignalEventsService } from '../services/signal-events.service';
import {
  GetSignalByIdDto,
  GetSignalByCodeDto,
  CreateSignalDto,
} from '../dto/signal-events.dto';
import { UpdateSignal } from '../types/signal-events.types';

@Controller('signals')
export class SignalEventsController {
  constructor(private readonly signalEventService: SignalEventsService) {}

  //signal events

  @Get()
  async getAllSignals() {
    return this.signalEventService.getAllSignals();
  }

  @Get('code/:code')
  async getSignalByCode(@Param() params: GetSignalByCodeDto) {
    return this.signalEventService.getSignalByCode(params.code);
  }

  @Get(':signalId')
  async getSignalById(@Param() params: GetSignalByIdDto) {
    return this.signalEventService.getSignalById(params.signalId);
  }

  // @Post('sync')
  // async createSignals(@Body() workflowSignals: CreateSignalDto[]) {
  //   return this.signalEventService.syncSignals(workflowSignals);
  // }

  @Put(':signalId')
  async updateSignal(
    @Param('signalId') signalId: number,
    @Body() updateSignalDto: UpdateSignal,
  ) {
    return this.signalEventService.updateSignal(signalId, updateSignalDto);
  }
}
