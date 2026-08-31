import { Body, Controller, Post, HttpCode, HttpStatus } from '@nestjs/common';
import { WorkflowsSyncService } from '../services/workflows.service';
import { SyncWorkflowsParams } from '../types/worklfows.type';

@Controller('workflows')
export class WorkflowsSyncController {
  constructor(private readonly workflowsSyncService: WorkflowsSyncService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async syncWorkflows(@Body() body: SyncWorkflowsParams) {
    return this.workflowsSyncService.syncWorkflows(body);
  }
}
