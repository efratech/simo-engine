import { Module } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { ExecuteService } from './services/execute.service';
import { ExecuteController } from './controllers/execute.controller';
import { HistoryController } from './controllers/history.controller';
import { HistoryService } from './services/history.service';
import { ApiJwtService } from 'src/common/guards/jwt-auth.service';
@Module({
  imports: [],
  controllers: [ExecuteController, HistoryController],
  providers: [ExecuteService, HistoryService, PrismaService, ApiJwtService],
  exports: [HistoryService],
})
export class IntegrationExecutionsModule {}
