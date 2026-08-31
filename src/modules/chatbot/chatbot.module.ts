import { Global, Module } from '@nestjs/common';
import { PrismaModule } from 'src/prisma/prisma.module';
import { EmbeddingService } from './services/embedding.service';
import { RagService } from './services/rag.service';
import { SessionCacheService } from './services/session-cache.service';
import { ChatbotOrchestratorService } from './services/chatbot-orchestrator.service';
import { ChatbotDataService } from './services/chatbot-data.service';
import { ChatbotOrchestratorController } from './controllers/chatbot-orchestrator.controller';
import { ChatbotDataController } from './controllers/chatbot-data.controller';

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [ChatbotOrchestratorController, ChatbotDataController],
  providers: [
    EmbeddingService,
    RagService,
    SessionCacheService,
    ChatbotOrchestratorService,
    ChatbotDataService,
  ],
  exports: [
    EmbeddingService,
    RagService,
    SessionCacheService,
    ChatbotOrchestratorService,
    ChatbotDataService,
  ],
})
export class ChatbotModule {}
