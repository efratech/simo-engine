import { BadRequestException, Injectable } from '@nestjs/common';
import * as yaml from 'js-yaml';
import { FilesService } from '../../integration-definitions/services/files.service';
import { IntegrationTypesService } from '../../integration-definitions/services/integration-types.service';
import { SyncIntegrationDto } from '../dto/integrations.dto';

@Injectable()
export class IntegrationsSyncService {
  constructor(
    private readonly filesService: FilesService,
    private readonly integrationTypesService: IntegrationTypesService,
  ) {}

  async syncIntegrations(dto: SyncIntegrationDto) {
    if (!dto?.yaml) {
      throw new BadRequestException('Integration sync expects a yaml string');
    }

    const parsedYaml = yaml.load(dto.yaml) as any;
    const integrationTypeData = parsedYaml?.integrationType;
    const integrationCode = integrationTypeData?.code;

    if (!integrationTypeData?.name) {
      throw new BadRequestException(
        'Invalid YAML structure: integrationType.name is required',
      );
    }

    if (!integrationCode) {
      throw new BadRequestException(
        'Invalid YAML structure: integrationType.code is required',
      );
    }

    const errors: { step: string; error: string }[] = [];

    const existingData =
      await this.integrationTypesService.getAllIntegrationTypes();
    const existingIntegration = existingData.data.find(
      (integration: any) => integration.code === integrationCode,
    );

    if (existingIntegration?.code) {
      let result: any;

      try {
        const payload = {
          ...integrationTypeData,
          actions: parsedYaml.actions,
          dependencies: parsedYaml.dependencies,
          updatedByUserId: dto.updatedByUserId ?? 1,
        };
        result = await this.integrationTypesService.updateByCode(
          existingIntegration.code,
          payload,
        );

        console.log(
          `✅ [Sync] → integrations → ${result.name} completed successfully.`,
        );
      } catch (e: any) {
        errors.push({ step: 'updateByCode', error: e?.message ?? String(e) });
      }

      if (errors.length > 0) {
        return {
          success: false,
          message: 'Integration sync completed with errors',
          errors,
        };
      }

      return {
        success: true,
        message: `Integration type ${integrationCode} updated successfully`,
      };
    }

    let result: any;

    try {
      const timestampedYaml = `${dto.yaml}\n# Generated at: ${Date.now()}\n# Random: ${Math.random()}`;
      const fileName =
        dto.fileName ??
        `${String(integrationCode).toLowerCase()}-${Date.now()}.yaml`;

      const file = await this.filesService.create({
        name: fileName,
        mimeType: 'application/x-yaml',
        size: Buffer.byteLength(timestampedYaml, 'utf8'),
        content: Buffer.from(timestampedYaml, 'utf8').toString('base64') as any,
        createdByUserId: dto.createdByUserId ?? 1,
      });

      result = await this.filesService.processYaml({
        fileId: file.id,
        force: true,
      });
    } catch (e: any) {
      errors.push({
        step: 'createIntegration',
        error: e?.message ?? String(e),
      });
    }

    if (errors.length > 0) {
      return {
        success: false,
        message: 'Integration sync completed with errors',
        errors,
      };
    }

    return {
      success: true,
      message: `Integration type ${integrationCode} created successfully`,
    };
  }
}
