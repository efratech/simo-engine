import { IsArray, IsBoolean, IsNumber, IsObject, IsOptional, IsString } from 'class-validator';

export class ChatbotOrchestratorMessageDto {
  @IsString()
  message!: string;

  @IsOptional()
  @IsArray()
  messages?: Array<{ role: string; content: string }>;

  @IsOptional()
  @IsString()
  systemPromptAddition?: string;

  @IsOptional()
  @IsBoolean()
  allowKBAnswer?: boolean;

  @IsOptional()
  @IsString()
  kbMessage?: string;

  @IsOptional()
  @IsArray()
  websites?: Array<{
    title: string;
    pages: Array<{
      url: string;
      content: string;
      sourceLastModified?: string;
    }>;
  }>;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsNumber()
  conversationId?: number;

  @IsOptional()
  @IsString()
  userMessage?: string;

  @IsOptional()
  @IsNumber()
  userId?: number;

  @IsOptional()
  @IsString()
  userType?: string;

  @IsOptional()
  @IsString()
  ip?: string;

  @IsOptional()
  @IsString()
  browser?: string;

  @IsOptional()
  @IsObject()
  userAgentData?: Record<string, any>;

  @IsOptional()
  @IsObject()
  llm?: {
    provider?: 'ollama-local' | 'ollama-cloud' | 'openai';
    model?: string;
    apiKey?: string;
    baseUrl?: string;
  };
}
