import {
  Controller,
  Post,
  Body,
  Put,
  Get,
  Req,
  Query,
  Delete,
  Param,
} from '@nestjs/common';
import { WorkflowsService } from '../services/workflows.service';
import { HttpException, HttpStatus } from '@nestjs/common';
import {
  DeleteWorkflowDto,
  GetWorkflowsDto,
  GetWorkflowByIdDto,
  GetWorkflowByRefUuidDto,
  GetWorkflowByCodeDto,
  DuplicateWorkflowDto,
  GetWorkflowsMessageStartEventDto,
} from '../dto/workflows.dto';
import { CreateWorkflow } from '../types/workflow.types';
import { ProcessorService } from '../services/processor.service';

@Controller('workflows')
export class WorkflowsController {
  constructor(
    private readonly workflowService: WorkflowsService,
    private readonly workflowProcessorService: ProcessorService,
  ) {}

  @Get()
  async getWorkflows(@Query() queryParams: GetWorkflowsDto) {
    return this.workflowService.getWorkflows(queryParams);
  }

  @Post()
  async createWorkflow(@Body() createWorkflowDto: CreateWorkflow) {
    return this.workflowService.createWorkflow(createWorkflowDto);
  }

  @Post('duplicate')
  async duplicateWorkflow(@Body() body: DuplicateWorkflowDto) {
    try {
      const { existingWorkflow, duplicatedWorkflow } =
        await this.workflowProcessorService.duplicateWorkflow(
          body.workflowId,
          body.userId,
        );

      return {
        message: 'Workflow duplicated successfully',
        existingWorkflow,
        duplicatedWorkflow,
      };
    } catch (error: any) {
      throw new HttpException(
        { error: 'Failed to duplicate workflow', details: error.message },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Get('message-start-event')
  async getWorkflowsMessageStartEvent(
    @Query() queryParams: GetWorkflowsMessageStartEventDto,
  ) {
    return this.workflowService.getWorkflowsMessageStartEvent({
      refCode: queryParams.refCode,
      page: queryParams.page ? Number(queryParams.page) : undefined,
      rowsPerPage: queryParams.rowsPerPage
        ? Number(queryParams.rowsPerPage)
        : undefined,
      paginated: queryParams.paginated === 'true' ? true : false,
    });
  }

  @Get('code/:code')
  async getWorkflowByCode(@Param() params: GetWorkflowByCodeDto) {
    return this.workflowService.getWorkflowByCode(params.code);
  }

  @Get('message-code/:messageCode')
  async getWorkflowByMessageCode(@Param('messageCode') messageCode: string) {
    return this.workflowService.getWorkflowByMessageCode({ messageCode });
  }

  @Get('uuid/:refUuid')
  async getWorkflowByRefUuid(@Param() params: GetWorkflowByRefUuidDto) {
    return this.workflowService.getWorkflowByRefUuid(params.refUuid);
  }

  @Get('id/:workflowId')
  async getWorkflowById(@Param() params: GetWorkflowByIdDto) {
    return this.workflowService.getWorkflowById(params.workflowId);
  }

  @Put('id/:workflowId')
  async updateWorkflow(
    @Param('workflowId') workflowId: number,
    @Body() data: CreateWorkflow,
  ) {
    return this.workflowService.updateWorkflow({ workflowId, data });
  }

  @Delete('id/:workflowId')
  async deleteWorkflow(@Param() params: DeleteWorkflowDto) {
    return this.workflowService.deleteWorkflow(params.workflowId);
  }

  @Post('restore/:workflowId')
  async restoreWorkflow(
    @Param('workflowId') workflowId: number,
    @Body() body: { updatedByUserId: number },
  ) {
    return this.workflowService.restoreWorkflow(
      workflowId,
      body.updatedByUserId,
    );
  }
}
