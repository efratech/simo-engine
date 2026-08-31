import { BadRequestException, Injectable } from '@nestjs/common';
import { CreateToolDto } from '../../mcp-internal/dto/tool.dto';
import { ToolsService } from '../../mcp-internal/services/tools-store.service';

@Injectable()
export class McpSyncService {
  constructor(private readonly toolsService: ToolsService) {}

  async syncMcp(tools?: CreateToolDto[]) {
    if (!Array.isArray(tools)) {
      throw new BadRequestException(
        'MCP tools sync expects an array body or an object with a tools array',
      );
    }

    const errors: { step: string; error: string }[] = [];
    let result:
      | Awaited<ReturnType<typeof this.toolsService.createBatch>>
      | undefined;

    try {
      result = await this.toolsService.createBatch(tools);
    } catch (e: any) {
      errors.push({ step: 'createBatch', error: e?.message ?? String(e) });
    }

    if (errors.length > 0) {
      return {
        success: false,
        message: 'MCP sync completed with errors',
        errors,
      };
    }

    return {
      success: true,
      message: `MCP tools sync completed successfully with ${result?.results.length ?? 0} tools processed`,
    };
  }
}
