import { Module } from '@nestjs/common';
import { ConnectionsController } from './controllers/connections.controller';
import { ConnectionsService } from './services/connections.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { ConnectionsOAuthController } from './controllers/connections-oauth.controller';
import { FilesController } from './controllers/files.controller';
import { IntegrationTypesController } from './controllers/integration-types.controller';
import { IntegrationsController } from './controllers/integrations.controller';
import { FilesService } from './services/files.service';
import { IntegrationTypesService } from './services/integration-types.service';
import { IntegrationsService } from './services/integrations.service';
import { ConnectionsOAuthService } from './services/connections-ouath.service';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';
import { AttachmentsModule } from 'src/modules/attachments/attachments.module';

@Module({
  imports: [AttachmentsModule],
  controllers: [
    ConnectionsController,
    ConnectionsOAuthController,
    FilesController,
    IntegrationTypesController,
    IntegrationsController,
  ],
  providers: [
    ConnectionsService,
    ConnectionsOAuthService,
    FilesService,
    IntegrationTypesService,
    IntegrationsService,
    PrismaService,
    ApiJwtService,
  ],
  exports: [
    ConnectionsService,
    ConnectionsOAuthService,
    FilesService,
    IntegrationTypesService,
    IntegrationsService,
  ],
})
export class IntegrationDefinitionsModule {}
