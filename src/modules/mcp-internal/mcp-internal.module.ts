import { Module } from '@nestjs/common';
import { OrchestratorController } from './controllers/orchestrator.controller';
import { ToolsController } from './controllers/tools.controller';
import { OrchestratorService } from './services/orchestrator.service';
import { ToolService } from './services/tools.service';
import { ToolsService } from './services/tools-store.service';
import { ToolRegistry } from './helpers/tool.registry';
import { PrismaModule } from 'src/prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [OrchestratorController, ToolsController],
  providers: [OrchestratorService, ToolService, ToolsService, ToolRegistry],
  exports: [OrchestratorService, ToolService, ToolsService, ToolRegistry],
})
export class McpInternalModule {}
