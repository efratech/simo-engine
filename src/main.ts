import { HttpAdapterHost, NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { SyncService } from './modules/sync/services/sync.service';
import { json, urlencoded } from 'express';
import { RealtimeService } from './modules/realtime/services/realtime.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['log', 'error', 'warn', 'debug', 'verbose'],
  });
  const configService = app.get(ConfigService);

  const httpAdapterHost = app.get(HttpAdapterHost);

  // Hook body parser must run before NestJS built-in body parser
  // const attachmentsMiddleware = new AttachmentsMiddleware();
  // app.use('/hooks/new', attachmentsMiddleware.use.bind(attachmentsMiddleware));

  app.use(json({ limit: '100mb' }));
  app.use(urlencoded({ limit: '100mb', extended: true }));

  app.use('/integration/executions', json({ limit: '10mb' }));
  app.use(
    '/integration/executions',
    urlencoded({ limit: '10mb', extended: true }),
  );

  const logger = new Logger('main');

  logger.log('Starting application...');

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      callback(null, origin);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    allowedHeaders: 'Content-Type, Authorization',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
      skipMissingProperties: true,
      exceptionFactory: (errors) => {
        errors.forEach((error) => {
          logger.error(`Validation failed for field: ${error.property}`);
          logger.error(`Value: ${error.value}`);
          logger.error(`Constraints: ${JSON.stringify(error.constraints)}`);
        });

        const messages = errors.map((error) => ({
          field: error.property,
          value: error.value,
          errors: error.constraints ? Object.values(error.constraints) : [],
        }));

        return new BadRequestException({
          message: 'Validation failed',
          errors: messages,
        });
      },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter(httpAdapterHost));
  app.useGlobalFilters(new HttpExceptionFilter(configService));
  await app.get(RealtimeService).initializeRealtime(app.getHttpServer());
  // Catch unhandled errors to prevent crashing
  process.on('uncaughtException', (error) => {
    logger.error(`Uncaught Exception: ${error.message}`);
    // Logger.error(`Uncaught Exception: ${error.message}`);
  });

  process.on('unhandledRejection', (reason, promise) => {
    logger.error(
      'Unhandled Rejection at:',
      promise,
      'reason:',
      reason instanceof Error ? reason.message : reason,
    );
    // Logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  });

  await app.listen(process.env.simo_PORT ?? 3001, '0.0.0.0');
  logger.log(
    'Application running on port ' + (process.env.simo_PORT ?? 3001),
  );

  await app.get(SyncService).initializeSyncService();
}

bootstrap();
