import { Injectable } from '@nestjs/common';
import { ToolDefinition, ToolRegistryEntry } from 'src/common/types/mcp.types';

@Injectable()
export class ToolRegistry {
  private tools: Map<string, ToolRegistryEntry> = new Map();

  register(toolDef: ToolDefinition, enabled = true): void {
    this.tools.set(toolDef.name, {
      tool: toolDef,
      enabled,
      createdAt: new Date(),
    });
  }

  registerBatch(toolDefs: ToolDefinition[], enabled = true): void {
    toolDefs.forEach((tool) => this.register(tool, enabled));
  }

  getTool(name: string): ToolDefinition | null {
    const entry = this.tools.get(name);
    return entry && entry.enabled ? entry.tool : null;
  }

  getAllTools(): ToolDefinition[] {
    return Array.from(this.tools.values())
      .filter((entry) => entry.enabled)
      .map((entry) => entry.tool);
  }

  getToolsByModule(moduleName: string): ToolDefinition[] {
    return Array.from(this.tools.values())
      .filter((entry) => entry.enabled && entry.tool.module === moduleName)
      .map((entry) => entry.tool);
  }

  setToolEnabled(name: string, enabled: boolean): boolean {
    const entry = this.tools.get(name);
    if (entry) {
      entry.enabled = enabled;
      return true;
    }
    return false;
  }

  hasTool(name: string): boolean {
    const entry = this.tools.get(name);
    return entry ? entry.enabled : false;
  }

  getToolCount(): number {
    return Array.from(this.tools.values()).filter((e) => e.enabled).length;
  }

  clear(): void {
    this.tools.clear();
  }

  getMetadata() {
    return {
      totalTools: this.tools.size,
      enabledTools: this.getToolCount(),
      tools: this.getAllTools().map((tool) => ({
        name: tool.name,
        module: tool.module,
        aliases: tool.aliases,
        moduleAliases: tool.moduleAliases,
        description: tool.description,
        parameters: tool.parameters,
      })),
    };
  }
}
