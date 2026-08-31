import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { HookSubmissionsService } from '../services/hook-submissions.service';
import {
  CreateHookSubmissionDto,
  GetHookSubmissionsDto,
  UpdateHookSubmissionDto,
} from '../dto/hook-submissions.dto';

@Controller('submissions')
export class HookSubmissionsController {
  constructor(private readonly submissionsService: HookSubmissionsService) {}

  @Post()
  create(@Body() params: CreateHookSubmissionDto) {
    return this.submissionsService.create(params);
  }

  @Get()
  getAll(@Query() query: GetHookSubmissionsDto) {
    return this.submissionsService.getAll(query);
  }

  @Get(':id')
  getById(@Param('id', ParseIntPipe) id: number) {
    return this.submissionsService.getById(id);
  }

  @Put(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateHookSubmissionDto,
  ) {
    return this.submissionsService.update({ id, ...dto });
  }

  @Delete(':id')
  delete(@Param('id', ParseIntPipe) id: number) {
    return this.submissionsService.delete(id);
  }

  @Put(':id/restore')
  restore(
    @Param('id', ParseIntPipe) id: number,
    @Body('updatedByUserId') updatedByUserId?: number,
  ) {
    return this.submissionsService.restore(id, updatedByUserId);
  }
}
