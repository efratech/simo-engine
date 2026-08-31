import {
  Body,
  Controller,
  Delete,
  forwardRef,
  Get,
  HttpException,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { InstancesService } from '../services/instances.service';
import {
  GetInstancesDto,
  GetInstanceByRefUuidDto,
  GetInstanceByIdDto,
  RestartInstanceDto,
  InstanceRefDto,
  DeleteInstanceDto,
} from '../dto/instances.dto';
import { WorkflowInstanceStatus } from 'src/common/constants/workflow';
import { WorkflowExecutionsService } from 'src/modules/workflow-executions/services/workflow-controller.service';

@Controller()
export class InstancesController {
  constructor(
    private readonly instancesService: InstancesService,
    @Inject(forwardRef(() => WorkflowExecutionsService))
    private readonly executionService: WorkflowExecutionsService,
  ) {}

  @Get()
  async getAllInstances() {
    try {
      return this.instancesService.getAllInstances();
    } catch (error: any) {
      throw new HttpException(
        {
          message: error.message || 'Failed to retrieve workflow instances',
          details: error.message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Put('instance/restart')
  async restartInstance(@Body() body: RestartInstanceDto) {
    try {
      const workflowInstance = await this.instancesService.findInstanceById(
        body.workflowInstanceId,
      );

      if (!workflowInstance) {
        throw new HttpException(
          {
            error: 'Workflow instance not found',
            details: `No workflow instance found with ID ${body.workflowInstanceId}`,
          },
          HttpStatus.NOT_FOUND,
        );
      }

      if (workflowInstance?.status === WorkflowInstanceStatus.COMPLETED) {
        throw new HttpException(
          {
            error: 'Workflow instance already completed',
            details: 'Cannot restart a completed workflow',
          },
          HttpStatus.BAD_REQUEST,
        );
      }

      await this.instancesService.restartInstance(body.workflowInstanceId);

      await this.executionService.workflowController({
        workflowInstance,
        restartWorkflowInstance: true,
      });

      return { message: 'Workflow restarted successfully' };
    } catch (error: any) {
      throw new HttpException(
        {
          error: 'Failed to restart workflow',
          details: (error as Error).message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get('workflow/:workflowId')
  async getWorkflowInstances(@Param() params: GetInstancesDto) {
    return this.instancesService.getInstancesByWorkflowId(params.workflowId);
  }

  @Get('refs/:refUuid')
  async getAllInstancesByRefUuid(@Param('refUuid') refUuid: string) {
    return this.instancesService.getAllInstancesByRefUuid(refUuid);
  }

  @Get('ref/:workflowInstanceRefUuid')
  async getWorkflowInstanceByRefUuid(@Param() params: GetInstanceByRefUuidDto) {
    return this.instancesService.getInstanceByRefUuid(
      params.workflowInstanceRefUuid,
    );
  }

  @Get(':instanceId')
  async getInstanceById(@Param() params: GetInstanceByIdDto) {
    return this.instancesService.getInstanceById(params.instanceId);
  }

  @Delete(':instanceId')
  async deleteInstance(@Param() params: DeleteInstanceDto) {
    return this.instancesService.deleteInstance(params.instanceId);
  }

  @Post('ref')
  async createInstanceRef(@Body() body: InstanceRefDto) {
    return this.instancesService.createInstanceRef({
      workflowInstanceId: body.workflowInstanceId,
      refCode: body.refCode,
      refUuid: body.refUuid,
    });
  }
}
