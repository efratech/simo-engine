import {
  Body,
  Controller,
  Delete,
  HttpException,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ProcessorService } from '../services/processor.service';
import {
  DefaultWorkflowsDto,
  PublishWorkflow,
  DiscardWorkflowDto,
  SaveWorkflowDto,
} from '../dto/workflows.dto';
import { WorkflowsService } from '../services/workflows.service';
import { VersionsService } from 'src/modules/workflow-definitions/services/versions.service';
import { FilesService } from 'src/modules/workflow-definitions/services/files.service';
import {
  WorkflowVersionStatus,
  WorkflowEventType,
} from 'src/common/constants/workflow';
import {
  extractMessageCode,
  extractStartEventType,
  generateUniqueMessageCode,
  replaceMessageCodeInXml,
} from 'src/common/bpmn/xml-utils';
import { BpmnParserService } from '../services/bpmn-parser.service';

@Controller('workflows')
export class ProcessorController {
  constructor(
    private readonly workflowProcessorService: ProcessorService,
    private readonly workflowService: WorkflowsService,
    private readonly versionService: VersionsService,
    private readonly fileService: FilesService,
    private readonly bpmnParser: BpmnParserService,
  ) {}

  // @Post('default-workflow')
  // async createDefaultWorkflow(@Body() body: DefaultWorkflowsDto) {
  //   return this.workflowProcessorService.syncDefaultWorkflows(
  //     body.defaultWorkflows,
  //   );
  // }

  @Post('save')
  async saveWorkflow(@Body() body: SaveWorkflowDto) {
    const workflowResult = await this.workflowService.getWorkflowById(
      body.workflowId,
    );

    const latestVersion = await this.versionService.getLatestVersion(
      body.workflowId,
    );

    if (!latestVersion) {
      throw new HttpException(
        'Save action: no workflow version found',
        HttpStatus.NOT_FOUND,
      );
    }

    //create new workflow draft
    if (latestVersion.publishStatus === WorkflowVersionStatus.PUBLISHED) {
      const workflowFile = await this.fileService.createFile({
        name: `${workflowResult?.workflow?.name}_draft.bpmn`,
        content: body.xml,
      });

      await this.versionService.createVersion({
        workflowId: body.workflowId,
        version: latestVersion.version + 1,
        publishStatus: WorkflowVersionStatus.DRAFT,
        workflowFileId: workflowFile.id,
      });
    }

    //workflow is not published, a draft already exists => replace it
    if (latestVersion.publishStatus !== WorkflowVersionStatus.PUBLISHED) {
      if (latestVersion.workflowFileId === null) {
        throw new HttpException(
          'Save action: No workflow file ID found for the latest version',
          HttpStatus.BAD_REQUEST,
        );
      }
      await this.fileService.updateFile({
        id: latestVersion.workflowFileId,
        workflowFileDto: {
          name: `${workflowResult?.workflow?.name}_draft.bpmn`,
          content: body.xml,
        },
      });
    }

    return { workflowResult };
  }

  @Post('publish')
  async publishWorkflow(@Body() body: PublishWorkflow) {
    try {
      let xmlContent = body.xml;

      const startEventType = await extractStartEventType(xmlContent);
      if (startEventType === WorkflowEventType.MESSAGE) {
        const messageCode = await extractMessageCode(xmlContent);

        if (messageCode) {
          const workflowById = await this.workflowService.getWorkflowById(
            body.workflowId,
          );

          if (workflowById.workflow?.workflowEventMessage[0]?.code) {
            const actualMessageCode =
              workflowById.workflow.workflowEventMessage[0]?.code;
            xmlContent = await replaceMessageCodeInXml({
              xmlContent,
              oldCode: messageCode,
              newCode: actualMessageCode,
            });
          } else {
            const existingWorkflow =
              await this.workflowService.getWorkflowByMessageCode({
                messageCode,
                includeDeleted: true,
              });

            if (existingWorkflow && existingWorkflow.id !== body.workflowId) {
              const newMessageCode = await generateUniqueMessageCode(
                this.workflowService,
              );

              xmlContent = await replaceMessageCodeInXml({
                xmlContent,
                oldCode: messageCode,
                newCode: newMessageCode,
              });
            }
          }
        }
      }

      const extractedElements =
        await this.bpmnParser.extractProcessElements(xmlContent);

      const workflowVersion = await this.versionService.getLatestVersion(
        body.workflowId,
      );

      if (workflowVersion?.publishStatus === WorkflowVersionStatus.PUBLISHED) {
        return await this.versionService.createNewPublishedVersion({
          workflowId: body.workflowId,
          extractedElements: extractedElements,
          xml: xmlContent,
        });
      } else {
        return await this.versionService.publishExistingVersion({
          workflowId: body.workflowId,
          extractedElements: extractedElements,
          xml: xmlContent,
        });
      }
    } catch (error: any) {
      throw new HttpException(
        {
          message: (error as Error).message,
          details: (error as Error).message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  @Delete('discard/:workflowId')
  async discardWorkflow(@Param() params: DiscardWorkflowDto) {
    try {
      let workflowVersion = await this.versionService.getLatestVersion(
        params.workflowId,
      );

      const workflow = await this.workflowService.getWorkflowById(
        params.workflowId,
      );

      if (!workflowVersion) {
        throw new HttpException(
          'Discard action: No workflow version found',
          HttpStatus.NOT_FOUND,
        );
      }

      if (workflowVersion.publishStatus !== WorkflowVersionStatus.PUBLISHED) {
        await this.versionService.deleteVersion(workflowVersion.id);
        if (workflowVersion.workflowFileId) {
          await this.fileService.deleteFile(workflowVersion.workflowFileId);
        }
      } else {
        return;
      }

      workflowVersion = await this.versionService.getLatestVersion(
        params.workflowId,
      );

      if (!workflowVersion?.workflowFileId) {
        throw new HttpException(
          'Discard action: No workflow file found for the latest published version',
          HttpStatus.NOT_FOUND,
        );
      }

      const workflowFile = await this.fileService.getFileById(
        workflowVersion.workflowFileId,
      );

      return { ...workflow, workflowVersion, workflowFile };
    } catch (error: any) {
      console.error('Error discarding workflow:', (error as Error).message);
      throw new HttpException(
        {
          message: 'Discard action: Failed to discard workflow',
          details: (error as Error).message,
        },
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
