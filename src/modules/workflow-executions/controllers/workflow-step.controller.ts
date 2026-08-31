import {
  Body,
  Controller,
  HttpException,
  HttpStatus,
  Put,
} from '@nestjs/common';
import { WorkflowStepService } from '../services/workflow-step.service';
import { RetryStepDto } from '../dto/retry-step.dto';

@Controller('step')
export class WorkflowStepController {
  constructor(private readonly workflowStepService: WorkflowStepService) {}

  @Put('retry')
  async retry(@Body() body: RetryStepDto) {
    try {
      return await this.workflowStepService.handleManualRetry({
        workflowInstanceId: body.workflowInstanceId,
        workflowInstanceStepId: body.workflowInstanceStepId,
        workflowInstanceTokenId: body.workflowInstanceTokenId,
      });
    } catch (error: any) {
      throw new HttpException(
        { error: 'Failed to execute workflow step', details: error.message },
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
