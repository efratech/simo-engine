import { IsString, IsOptional, IsObject, IsArray } from "class-validator";

export class ExecuteToolDto {
  @IsString()
  toolName!: string;

  @IsOptional()
  @IsObject()
  params?: Record<string, any>;
}

export class OrchestratorMessageDto {
  @IsString()
  message!: string;

  @IsOptional()
  @IsArray()
  messages?: Array<{ role: string; content: string }>;

  @IsOptional()
  @IsString()
  internalToken?: string;

  @IsOptional()
  @IsString()
  apiBase?: string;

  @IsOptional()
  @IsArray()
  activeModules?: string[];

  @IsOptional()
  @IsObject()
  context?: Record<string, any>;
}
