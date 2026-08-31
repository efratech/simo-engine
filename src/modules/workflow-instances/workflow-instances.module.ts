import { forwardRef, Module } from '@nestjs/common';
import { InstancesService } from './services/instances.service';
import { InstancesController } from './controllers/instances.controller';
import { InstanceStepsService } from './services/instance-steps.service';
import { InstanceStepsController } from './controllers/instance-steps.controller';
import { InstanceTokensService } from './services/instance-tokens.service';
import { InstanceXmlService } from './services/instance-xml.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { WorkflowDefinitionsModule } from 'src/modules/workflow-definitions/workflow-definitions.module';
import { WorkflowExecutionsModule } from 'src/modules/workflow-executions/workflow-executions.module';

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => WorkflowDefinitionsModule),
    forwardRef(() => WorkflowExecutionsModule),
  ],
  controllers: [InstancesController, InstanceStepsController],
  providers: [
    InstancesService,
    InstanceStepsService,
    InstanceTokensService,
    InstanceXmlService,
  ],
  exports: [
    InstancesService,
    InstanceStepsService,
    InstanceTokensService,
    InstanceXmlService,
  ],
})
export class WorkflowInstancesModule {}
