import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { EmitEventParamsDto } from '../dto/realtime.dto';
import { RealtimeService } from '../services/realtime.service';

@Controller()
export class RealtimeController {
  constructor(private readonly realtimeService: RealtimeService) {}

  @Post('emit/:event')
  emitEvent(
    @Param() params: EmitEventParamsDto,
    @Headers('authorization') authorization: string | undefined,
    @Body() eventData: unknown,
    @Res() res: Response,
  ) {
    const eventName = params.event;

    this.realtimeService.emit(eventName, eventData);
    return res.status(200).send(`Event '${eventName}' received`);
  }

  @Get('connections')
  getConnections(
    @Headers('authorization') authorization: string | undefined,
    @Res() res: Response,
  ) {
    return res.status(200).json(this.realtimeService.getConnections());
  }
}
