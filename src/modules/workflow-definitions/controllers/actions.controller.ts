import { Body, Controller, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { ActionsService } from '../services/actions.service';
import {
  GetActionByCodeDto,
  GetActionByIdDto,
  GetActionGroupByCodeDto,
  UpdateActionDto,
} from '../dto/actions.dto';
import { Action } from '../types/action.types';

@Controller('actions')
export class ActionsController {
  constructor(private readonly actionService: ActionsService) {}

  // @Post('sync')
  // syncActions(
  //   @Body()
  //   body: {
  //     workflowActions: Action[];
  //     workflowGroupCode: string;
  //   },
  // ) {
  //   return this.actionService.syncActions({
  //     workflowActions: body.workflowActions,
  //     workflowGroupCode: body.workflowGroupCode,
  //   });
  // }

  @Get()
  getAllActions() {
    return this.actionService.getAllActions();
  }

  @Get('resolve-fields')
  resolveActionFields(@Query('actionCode') actionCode: string, @Req() req: Request) {
    const { actionCode: _, ...params } = req.query as Record<string, string>;
    return this.actionService.resolveActionFields({ actionCode, params });
  }

  @Get('group/:workflowGroupCode')
  getActionsByGroupCode(@Param() params: GetActionGroupByCodeDto) {
    return this.actionService.getActionsByGroupCode(params.workflowGroupCode);
  }

  @Get('code/:code')
  getActionByCode(@Param() params: GetActionByCodeDto) {
    return this.actionService.getActionByCode(params.code);
  }

  @Get(':actionId')
  getActionById(@Param() params: GetActionByIdDto) {
    return this.actionService.getActionById(params.actionId);
  }

  @Put(':actionId')
  updateAction(
    @Param() params: UpdateActionDto,
    @Body() body: Partial<Action>,
  ) {
    return this.actionService.updateAction(params.actionId, body);
  }
}
