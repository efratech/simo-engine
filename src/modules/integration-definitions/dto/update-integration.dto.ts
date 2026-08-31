import {
  IsOptional,
  IsString,
  IsBoolean,
  IsNumber,
  IsObject,
} from 'class-validator';

export class UpdateIntegrationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  integrationData?: any;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsNumber()
  updatedByUserId?: number;
}
