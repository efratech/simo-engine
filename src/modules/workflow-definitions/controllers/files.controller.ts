import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { FilesService } from '../services/files.service';
import {
  GetDefaultTemplateQueryDto,
  FileDto,
  FileParamDto,
} from '../dto/files.dto';

@Controller('files')
export class FilesController {
  constructor(private readonly fileService: FilesService) {}

  @Post()
  createFile(@Body() workflowFileDto: FileDto) {
    return this.fileService.createFile(workflowFileDto);
  }

  @Get('default-template')
  getDefaultTemplate(@Query() query: GetDefaultTemplateQueryDto) {
    const { workflowRef, defaultTemplateType } = query;
    return this.fileService.getDefaultTemplate({
      workflowRef,
      defaultTemplateType,
    });
  }

  @Get(':fileId')
  getFileById(@Param() params: FileParamDto) {
    return this.fileService.getFileById(params.fileId);
  }

  @Put(':fileId')
  updateFile(@Param() params: FileParamDto, @Body() workflowFileDto: FileDto) {
    return this.fileService.updateFile({
      id: params.fileId,
      workflowFileDto,
    });
  }

  @Delete(':fileId')
  deleteFile(@Param() params: FileParamDto) {
    return this.fileService.deleteFile(params.fileId);
  }
}
