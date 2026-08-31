import { Controller, Post, Body, Get, Req } from '@nestjs/common';
import { OrchestratorService } from '../services/orchestrator.service';
import { OrchestratorMessageDto } from '../dto/orchestrator.dto';
import { IRequest } from 'src/common/types/mcp.types';

/**
 * Controller matching Python's HTTP endpoint exactly:
 * return { "role": "assistant", "content": result }
 * Route: POST /internal/orchestrator
 */
@Controller('orchestrator')
export class OrchestratorController {
  constructor(private readonly orchestratorService: OrchestratorService) {}

  @Post()
  async processMessage(
    @Body() dto: OrchestratorMessageDto,
    @Req() req: IRequest,
  ) {
    const token = dto.internalToken || (req as any).token;
    if (!token) {
      throw new Error('Authorization token is required');
    }

    // Call processMessage (which now returns Python-format: {result, tool_used, parameters})
    const result = await this.orchestratorService.processMessage(
      dto,
      token,
      dto.activeModules,
      dto.messages,
      dto.apiBase,
    );

    // Return EXACTLY the same as Python endpoint:
    // return { "role": "assistant", "content": result }
    return {
      role: 'assistant',
      content: result,
    };
  }

  @Get('tools')
  async getAvailableTools() {
    return this.orchestratorService.getAvailableTools();
  }
}
