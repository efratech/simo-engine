import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { InstanceStepsService } from '../services/instance-steps.service';
import {
  GetInstanceStepsDto,
  UpdateInstanceStepDto,
} from '../dto/instance-steps.dto';

@Controller('steps')
export class InstanceStepsController {
  constructor(private readonly instanceStepsService: InstanceStepsService) {}

  @Get(':instanceActivityId/data')
  async getInstanceActivityData(
    @Param('instanceActivityId') instanceActivityId: number,
  ) {
    return this.instanceStepsService.getInstanceActivityData(
      instanceActivityId,
    );
  }

  @Get('instance/:instanceId')
  async getInstanceSteps(@Param() params: GetInstanceStepsDto) {
    return this.instanceStepsService.getInstanceSteps(params.instanceId);
  }

  @Put(':instanceStepId')
  async updateInstanceStep(
    @Param() params: UpdateInstanceStepDto,
    @Body() data: any,
  ) {
    return this.instanceStepsService.updateInstanceStep({
      instanceStepId: params.instanceStepId,
      data: data,
    });
  }
}
