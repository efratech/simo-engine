import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { RefsService } from '../services/refs.service';
import { GetRefsByGroupCodeDto } from '../dto/refs.dto';
import { WorkflowRef } from '../types/ref.types';

@Controller('refs')
export class RefsController {
  constructor(private readonly refService: RefsService) {}

  @Get()
  getAllWorkflowRefs() {
    return this.refService.getAllRefs();
  }

  // @Post('sync')
  // syncRefs(
  //   @Body()
  //   body: {
  //     workflowRefs: WorkflowRef[];
  //     workflowGroupCode: string;
  //   },
  // ) {
  //   return this.refService.syncRefs({
  //     workflowRefs: body.workflowRefs,
  //     workflowGroupCode: body.workflowGroupCode,
  //   });
  // }

  @Get('group/:groupCode')
  getRefsByGroupCode(@Param() params: GetRefsByGroupCodeDto) {
    return this.refService.getRefsByGroupCode(params.groupCode);
  }
}
