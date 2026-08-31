import { MiddlewareConsumer, Module, RequestMethod } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { PrismaService } from './prisma/prisma.service';
import { PrismaModule } from './prisma/prisma.module';
import { WorkflowDefinitionsModule } from 'src/modules/workflow-definitions/workflow-definitions.module';
import { LoggerMiddleware } from './common/middleware/logger.middleware';
import { JwtModule } from '@nestjs/jwt';
import { WorkflowInstancesModule } from './modules/workflow-instances/workflow-instances.module';
import { ScheduleModule } from '@nestjs/schedule';
import { WorkflowEventsQueueModule } from './modules/workflow-events-queue/workflow-events-queue.module';
import { CronJobsModule } from './modules/cron-jobs/cron-jobs.module';
import { WorkflowSettingsModule } from './modules/workflow-settings/workflow-settings.module';
import { WorkflowExecutionsModule } from './modules/workflow-executions/workflow-executions.module';
import { RouterModule } from '@nestjs/core';
import { McpInternalModule } from './modules/mcp-internal/mcp-internal.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { IntegrationDefinitionsModule } from './modules/integration-definitions/integration-definitions.module';
import { IntegrationExecutionsModule } from './modules/integration-executions/integration-executions.module';
import { HooksModule } from './modules/hooks/hooks.module';
import { ChatbotModule } from './modules/chatbot/chatbot.module';
import { SyncModule } from './modules/sync/sync.module';
import { AttachmentsModule } from './modules/attachments/attachments.module';
import { ThrottlerModule } from '@nestjs/throttler';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { SettingsModule } from './modules/settings/settings.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 10 }]),
    PrismaModule,
    WorkflowDefinitionsModule,

    JwtModule.register({
      secret: process.env.simo_JWT_SECRET,
      signOptions: { expiresIn: 30 },
    }),
    WorkflowInstancesModule,
    WorkflowEventsQueueModule,
    CronJobsModule,
    WorkflowSettingsModule,
    WorkflowExecutionsModule,

    IntegrationExecutionsModule,
    IntegrationDefinitionsModule,
    ChatbotModule,

    McpInternalModule,

    SyncModule,

    RealtimeModule,
    HooksModule,
    AttachmentsModule,

    // prettier-ignore
    UsersModule,
    AuthModule,
    SettingsModule,
    RouterModule.register([
      {
        path: 'workflow',
        children: [
          { path: '/definitions', module: WorkflowDefinitionsModule },
          { path: '/events', module: WorkflowEventsQueueModule },
          { path: '/executions', module: WorkflowExecutionsModule },
          { path: '/instances', module: WorkflowInstancesModule },
          { path: '/settings', module: WorkflowSettingsModule },
        ],
      },

      {
        path: 'integration',
        children: [
          { path: '/definitions', module: IntegrationDefinitionsModule },
          { path: '/executions', module: IntegrationExecutionsModule },
        ],
      },

      {
        path: 'mcp',
        children: [
          { path: '/internal', module: McpInternalModule },
          { path: '/chatbot', module: ChatbotModule },
        ],
      },

      {
        path: 'sync',
        children: [{ path: '/', module: SyncModule }],
      },

      {
        path: 'realtime',
        children: [{ path: '/service', module: RealtimeModule }],
      },

      {
        path: 'hooks',
        children: [{ path: '/', module: HooksModule }],
      },

      {
        path: '',
        children: [{ path: '/', module: AttachmentsModule }],
      },
      {
        path: '',
        children: [{ path: '/', module: UsersModule }],
      },
      {
        path: '',
        children: [{ path: '/', module: AuthModule }],
      },
      {
        path: 'settings',
        children: [{ path: '/', module: SettingsModule }],
      },
    ]),
  ],

  controllers: [AppController],
  providers: [AppService, PrismaService],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(LoggerMiddleware)
      .exclude('integration/definitions/connections/oauth2/(.*)', {
        path: 'hooks/new/(.*)',
        method: RequestMethod.ALL,
      })
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}
