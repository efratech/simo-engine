import {
  IsNotEmpty,
  IsString,
  IsBoolean,
  IsOptional,
  IsArray,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export interface YamlStructure {
  integrationType: {
    name: string;
    type: string;
    active: boolean;
    isDefault?: boolean;
    description?: string;
    code?: string;
    icon?: string;
    integrationFields?: Record<string, any>;
    connectionFields?: Record<string, any>;
    allowMultipleConnections?: boolean;
    allowMultipleIntegrations?: boolean;
  };
  dependencies?: {
    runtime: Array<{
      name: string;
      version: string;
      required: boolean;
      description?: string;
    }>;
  };
  actions?: Array<{
    name: string;
    params: Record<string, string>;
    description?: string;
    script: string;
  }>;
}

class CreateActionDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsObject()
  params?: Record<string, string>;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  script: string;
}

export class CreateIntegrationTypeDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  type: string;

  @IsNotEmpty()
  @IsBoolean()
  active: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  icon?: string;

  @IsOptional()
  @IsObject()
  integrationFields?: Record<string, any>;

  @IsOptional()
  @IsObject()
  connectionFields?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  allowMultipleConnections?: boolean;

  @IsOptional()
  @IsBoolean()
  allowMultipleIntegrations?: boolean;

  @IsOptional()
  @IsObject()
  dependencies?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateActionDto)
  actions?: CreateActionDto[];
}
