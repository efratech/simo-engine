import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { DocumentChunk } from '../types/document.interface';
import { RagService } from './rag.service';
import { ChatbotDataService } from './chatbot-data.service';
import { runOrchestrator } from '../helpers/run-orchestrator.helper';

type ChatbotLlmSettings = {
  provider?: 'ollama-local' | 'ollama-cloud' | 'openai';
  model?: string;
  apiKey?: string;
  baseUrl?: string;
};

function getLlmSettingsFromValue(value: any): ChatbotLlmSettings | undefined {
  if (!value?.llmProvider && !value?.llmModel) return undefined;

  if (value.llmProvider === 'openai') {
    return {
      provider: 'openai',
      model: value.llmModel || undefined,
      apiKey: value.llmApiKey || undefined,
    };
  }

  if (value.llmProvider === 'ollama-cloud') {
    return {
      provider: 'ollama-cloud',
      model: value.llmModel || undefined,
      apiKey: value.llmApiKey || undefined,
    };
  }

  return {
    provider: 'ollama-local',
    model: value.llmModel || undefined,
    baseUrl: value.llmBaseUrl || undefined,
  };
}

@Injectable()
export class ChatbotOrchestratorService {
  constructor(
    private ragService: RagService,
    private dataService: ChatbotDataService,
  ) {}

  async processMessage(dto: {
    message: string;
    messages?: Array<{ role: string; content: string }>;
    systemPromptAddition?: string;
    allowKBAnswer?: boolean;
    kbMessage?: string;
    websites?: Array<{
      title: string;
      pages: Array<{ url: string; content: string }>;
    }>;
    sessionId?: string;
    conversationId?: number;
    userMessage?: string;
    userId?: number;
    userType?: string;
    ip?: string;
    browser?: string;
    userAgentData?: Record<string, any>;
    llm?: ChatbotLlmSettings;
  }) {
    if (!dto.message) throw new Error('message is required');

    const sessionId = dto.sessionId || uuidv4();
    const userType = dto.userType || (dto.userId ? 'portal' : 'public');
    let conversationId = dto.conversationId ?? null;

    if (conversationId) {
      try {
        const existing =
          await this.dataService.findConversation(conversationId);
        if (dto.userAgentData && !existing.userAgentData) {
          await this.dataService.updateConversation(conversationId, {
            userAgentData: dto.userAgentData,
          });
        }
      } catch {
        const created = await this.dataService.createConversation({
          type: userType === 'portal' ? 1 : 0,
          userType,
          userId: dto.userId ?? null,
          createdByUserId: dto.userId ?? null,
          ip: dto.ip,
          browser: dto.browser,
          userAgentData: dto.userAgentData,
        });
        conversationId = created.id;
      }
    } else {
      const created = await this.dataService.createConversation({
        type: userType === 'portal' ? 1 : 0,
        userType,
        userId: dto.userId ?? null,
        createdByUserId: dto.userId ?? null,
        ip: dto.ip,
        browser: dto.browser,
        userAgentData: dto.userAgentData,
      });
      conversationId = created.id;
    }

    const [kbResult, websiteResult] = await Promise.all([
      this.dataService.findKnowledgeBases({ activeOnly: true }),
      this.dataService.findWebsites({ activeOnly: true }),
    ]);
    const settings = await this.dataService.getSettings(dto.userId);
    const settingValue = (settings?.value ?? {}) as any;
    const llmSettings = dto.llm ?? getLlmSettingsFromValue(settingValue);

    const kb: DocumentChunk[] = [];
    for (const item of kbResult.data) {
      const content = [item.name, item.description].filter(Boolean).join('\n');
      if (content.trim()) {
        const chunks = this.ragService.chunkText(content, 220, 40);
        for (const chunk of chunks) {
          const chunkContent = chunk.startsWith(item.name)
            ? chunk
            : `${item.name}\n${chunk}`;
          kb.push(
            await this.ragService.createDocument(
              chunkContent,
              item.id,
              item.name,
              null,
              null,
            ),
          );
        }
      }
    }

    const websiteKb: DocumentChunk[] = [];
    const websites = [...websiteResult.data, ...(dto.websites ?? [])];
    for (const website of websites as any[]) {
      for (const page of website.pages ?? []) {
        if (page.content) {
          const chunks = this.ragService.chunkText(page.content, 220);
          for (const chunk of chunks) {
            websiteKb.push(
              await this.ragService.createDocument(
                chunk,
                null,
                null,
                website.title || page.url,
                page.url,
              ),
            );
          }
        }
      }
    }

    const dbMessages = conversationId
      ? await this.dataService.recentMessages(conversationId, 3)
      : [];
    const history = dbMessages.map((message: any) => ({
      role: message.role,
      content: String(message.content ?? ''),
    }));
    const conversationHistory =
      history.length > 0
        ? history
        : dto.messages && dto.messages.length > 0
          ? dto.messages.slice(0, -1)
          : [];

    if (dto.userMessage && conversationId) {
      await this.dataService.addMessage(
        conversationId,
        'user',
        dto.userMessage,
      );
    }
    const orchestratorResponse = await runOrchestrator(
      dto.message,
      [...websiteKb, ...kb],
      conversationHistory,
      dto.systemPromptAddition ?? '',
      dto.allowKBAnswer ?? true,
      dto.kbMessage ?? '',
      settingValue.generalContext ?? '',
      settingValue.language ?? 'romanian',
      false,
      this.ragService,
      llmSettings,
    );

    let content = orchestratorResponse.content || '';
    if (typeof content === 'string') {
      try {
        const parsed = JSON.parse(content);
        if (parsed.tool === 'final_answer' && parsed.parameters?.text)
          content = parsed.parameters.text;
        else if (parsed.result !== undefined) content = parsed.result;
      } catch {}
    }

    if (conversationId) {
      await this.dataService.addMessage(conversationId, 'assistant', content);
    }

    for (const kbId of orchestratorResponse.usedKbIds || []) {
      try {
        await this.dataService.incrementKnowledgeBaseCount(kbId);
      } catch {}
    }

    return {
      ...orchestratorResponse,
      content,
      sessionId,
      conversationId,
    };
  }
}
