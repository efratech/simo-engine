import {
  IsOptional,
  IsString,
  IsBoolean,
  IsArray,
  IsNumber,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class ActionDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  params?: Record<string, any>;

  @IsOptional()
  @IsString()
  script?: string;

  @IsOptional()
  @IsString()
  code?: string;
}

export class UpdateIntegrationTypeDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  type?: string;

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
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsObject()
  integrationFields?: Record<string, any>;

  @IsOptional()
  @IsObject()
  connectionFields?: Record<string, any>;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ActionDto)
  actions?: ActionDto[];

  @IsOptional()
  @IsObject()
  dependencies?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  installDependencies?: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  allowMultipleConnections?: boolean;

  @IsOptional()
  @IsBoolean()
  allowMultipleIntegrations?: boolean;

  @IsOptional()
  @IsNumber()
  updatedByUserId?: number;
}
