import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Request } from 'express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AttachmentsInterceptor } from 'src/modules/attachments/interceptors/attachments.interceptor';
import { HooksService } from '../services/hooks.service';
import { HookSubmissionsService } from '../services/hook-submissions.service';
import {
  CreateHookDto,
  GetHooksDto,
  RegenerateTokenDto,
  UpdateHookDto,
} from '../dto/hooks.dto';

@Controller('definitions')
export class HooksController {
  constructor(private readonly hooksService: HooksService) {}

  @Get()
  getAll(@Query() query: GetHooksDto) {
    return this.hooksService.getAll(query);
  }

  @Get('by-token/:token')
  getByToken(@Param('token') token: string) {
    return this.hooksService.getByToken(token);
  }

  @Get(':id')
  getById(@Param('id', ParseIntPipe) id: number) {
    return this.hooksService.getById(id);
  }

  @Post()
  create(@Body() dto: CreateHookDto) {
    return this.hooksService.create(dto);
  }

  @Put(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateHookDto) {
    return this.hooksService.update({ id, ...dto });
  }

  @Delete(':id')
  delete(@Param('id', ParseIntPipe) id: number) {
    return this.hooksService.delete(id);
  }

  @Post(':id/restore')
  restore(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: RegenerateTokenDto,
  ) {
    return this.hooksService.restore({
      id,
      updatedByUserId: body.updatedByUserId,
    });
  }

  @Put(':id/regenerate')
  regenerateToken(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: RegenerateTokenDto,
  ) {
    return this.hooksService.regenerateToken({
      id,
      updatedByUserId: body.updatedByUserId,
    });
  }
}

@Controller('new')
export class HookSubmitController {
  constructor(
    private readonly hookSubmissionsService: HookSubmissionsService,
  ) {}

  @Post(':token')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @UseInterceptors(AttachmentsInterceptor)
  submit(
    @Param('token') token: string,
    @Req() req: Request,
    @Headers('content-type') contentType: string = '',
  ) {
    return this.hookSubmissionsService.processSubmission({
      token,
      body: req.body,
      contentType,
      files: (req as any).files ?? [],
    });
  }
}
