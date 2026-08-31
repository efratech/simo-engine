import { Controller, Get, Param, Res } from '@nestjs/common';
import { Response } from 'express';
import { AttachmentsService } from '../services/attachments.service';
import { GetFilesByRefUuidParamDto, ReadFileParamDto } from '../dto/attachments.dto';

@Controller('files')
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Get(':uuid')
  async readFile(@Param() { uuid }: ReadFileParamDto, @Res() res: Response) {
    const { file, buffer } = await this.attachmentsService.readFile(uuid);
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${file.name}"`,
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  }

  @Get('/all/:refUuid')
  async getFilesByRefUuid(@Param() { refUuid }: GetFilesByRefUuidParamDto) {
    return this.attachmentsService.getFilesByRefUuid(refUuid);
  }
}
