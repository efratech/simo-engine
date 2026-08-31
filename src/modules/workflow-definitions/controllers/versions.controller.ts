import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { VersionsService } from '../services/versions.service';
import {
  CreateVersionDto,
  DeleteVersionDto,
  GetVersionDto,
  UpdateVersionDto,
} from '../dto/versions.dto';

@Controller('versions')
export class VersionsController {
  constructor(private readonly versionsService: VersionsService) {}

  @Post('import-check')
  checkImportStartEventType(
    @Body() body: { workflowId: number; uploadedXmlContent: string },
  ) {
    return this.versionsService.checkImportStartEventType(body);
  }

  @Post()
  createVersion(@Body() body: CreateVersionDto) {
    return this.versionsService.createVersion(body);
  }

  @Get('workflow/:workflowId')
  getAllVersions(@Param() params: GetVersionDto) {
    return this.versionsService.getAllVersions(params.workflowId);
  }

  @Get('workflow/:workflowId/latest')
  async getLatestVersion(@Param() params: GetVersionDto) {
    const latestVersion = await this.versionsService.getLatestVersion(
      params.workflowId,
    );
    if (!latestVersion) {
      throw new HttpException(
        'No workflow version found',
        HttpStatus.NOT_FOUND,
      );
    }
    return latestVersion;
  }

  @Get('workflow/:workflowId/latest-published')
  getLatestPublishedVersion(@Param() params: GetVersionDto) {
    return this.versionsService.getLatestPublishedVersion(params.workflowId);
  }

  @Put(':workflowVersionId')
  updateVersion(
    @Param() params: UpdateVersionDto,
    @Body()
    body: {
      version?: number;
      publishStatus?: number;
      workflowFileId?: number | null;
    },
  ) {
    return this.versionsService.updateVersion({
      workflowVersionId: params.workflowVersionId,
      version: body.version,
      publishStatus: body.publishStatus,
      workflowFileId: body.workflowFileId ?? null,
    });
  }

  @Delete(':workflowVersionId')
  deleteVersion(@Param() params: DeleteVersionDto) {
    return this.versionsService.deleteVersion(params.workflowVersionId);
  }
}
