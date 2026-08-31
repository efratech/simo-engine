import { Controller, Post, Body, Get, ParseIntPipe, Param} from "@nestjs/common";
import { ToolsService } from "../services/tools-store.service";
import { CreateToolDto } from "../dto/tool.dto";

@Controller("tools")
export class ToolsController {
  constructor(private readonly toolsService: ToolsService) {}

  /**
   * POST /tools/register
   * Register one or more tools (batch upsert by name).
   */
  @Post("register")
  async registerTool(@Body() dtos: CreateToolDto[]) {
    const result = await this.toolsService.createBatch(dtos);
    return {
      status: "success",
      data: result,
      message: `Registered ${result.results.filter((r) => r.registered).length}/${result.results.length} tools`,
    };
  }

  /**
   * GET /tools/stored
   * List all tools stored in the JSON file.
   */
  @Get("stored")
  async listStoredTools() {
    const tools = await this.toolsService.listAll();
    return {
      status: "success",
      data: tools,
      count: tools.length,
    };
  }
  
  @Get("stored/:id")
  async listStoredTool(@Param('id', ParseIntPipe) id: number) {
    const tool = await this.toolsService.findById(id);
    if (!tool) {
      return {
        status: "error",
        message: "Tool not found",
      };
    }
    return {
      status: "success",
      data: tool,
    };
  }

}
