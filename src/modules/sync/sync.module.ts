import { forwardRef, Module } from '@nestjs/common';
import { WorkflowsSyncController } from './controllers/workflows.controller';
import { IntegrationsSyncController } from './controllers/integrations.controller';
import { McpSyncController } from './controllers/mcp.controller';
import { CronJobsSyncController } from './controllers/cron-jobs.controller';
import { WorkflowsSyncService } from './services/workflows.service';
import { IntegrationsSyncService } from './services/integrations.service';
import { McpSyncService } from './services/mcp.service';
import { SyncService } from './services/sync.service';
import { CronJobsSyncService } from './services/cron-jobs.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { WorkflowDefinitionsModule } from 'src/modules/workflow-definitions/workflow-definitions.module';
import { McpInternalModule } from '../mcp-internal/mcp-internal.module';
import { IntegrationDefinitionsModule } from '../integration-definitions/integration-definitions.module';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';
import { CronJobsModule } from '../cron-jobs/cron-jobs.module';

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => WorkflowDefinitionsModule),
    McpInternalModule,
    IntegrationDefinitionsModule,
    CronJobsModule,
  ],

  controllers: [
    WorkflowsSyncController,
    IntegrationsSyncController,
    McpSyncController,
    CronJobsSyncController,
  ],
  providers: [
    WorkflowsSyncService,
    IntegrationsSyncService,
    McpSyncService,
    CronJobsSyncService,
    SyncService,
    ApiJwtService,
  ],
  exports: [
    WorkflowsSyncService,
    IntegrationsSyncService,
    McpSyncService,
    CronJobsSyncService,
    SyncService,
  ],
})
export class SyncModule {}
