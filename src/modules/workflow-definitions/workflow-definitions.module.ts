import { forwardRef, Module } from '@nestjs/common';
import { WorkflowsService } from './services/workflows.service';
import { ProcessorService } from './services/processor.service';
import { BpmnParserService } from './services/bpmn-parser.service';
import { FilesService } from './services/files.service';
import { RefsService } from './services/refs.service';
import { VersionsService } from './services/versions.service';
import { GroupsService } from './services/groups.service';
import { ActionsService } from './services/actions.service';
import { WorkflowsController } from './controllers/workflows.controller';
import { ProcessorController } from './controllers/processor.controller';
import { FilesController } from './controllers/files.controller';
import { RefsController } from './controllers/refs.controller';
import { VersionsController } from './controllers/versions.controller';
import { GroupsController } from './controllers/groups.controller';
import { ActionsController } from './controllers/actions.controller';
import { ResponsibleController } from './controllers/responsible.controller';
import { ResponsibleService } from './services/responsible.service';
import { PrismaModule } from 'src/prisma/prisma.module';
import { WorkflowEventsQueueModule } from 'src/modules/workflow-events-queue/workflow-events-queue.module';
import { WorkflowInstancesModule } from 'src/modules/workflow-instances/workflow-instances.module';
import { WorkflowExecutionsModule } from 'src/modules/workflow-executions/workflow-executions.module';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';

@Module({
  imports: [
    forwardRef(() => WorkflowEventsQueueModule),
    PrismaModule,
    forwardRef(() => WorkflowInstancesModule),
    forwardRef(() => WorkflowExecutionsModule),
  ],
  providers: [
    WorkflowsService,
    ProcessorService,
    BpmnParserService,
    FilesService,
    RefsService,
    VersionsService,
    GroupsService,
    ActionsService,
    ApiJwtService,
    ResponsibleService,
  ],

  controllers: [
    WorkflowsController,
    ProcessorController,
    FilesController,
    RefsController,
    VersionsController,
    GroupsController,
    ActionsController,
    ResponsibleController,
  ],

  exports: [
    WorkflowsService,
    ProcessorService,
    BpmnParserService,
    FilesService,
    RefsService,
    VersionsService,
    GroupsService,
    ActionsService,
    ResponsibleService,
  ],
})
export class WorkflowDefinitionsModule {}
