import { Body, Controller, Post } from '@nestjs/common';
import { McpSyncService } from '../services/mcp.service';
import { SyncMcpToolsDto } from '../dto/mcp.dto';
import { CreateToolDto } from '../../mcp-internal/dto/tool.dto';

@Controller('mcp')
export class McpSyncController {
  constructor(private readonly mcpSyncService: McpSyncService) {}

  @Post()
  async syncMcp(@Body() body: SyncMcpToolsDto | CreateToolDto[]) {
    const tools = Array.isArray(body) ? body : body?.tools;
    return await this.mcpSyncService.syncMcp(tools);
  }
}
