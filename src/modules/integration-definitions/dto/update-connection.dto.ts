import {
  IsOptional,
  IsNumber,
  IsString,
  IsBoolean,
  IsObject,
} from 'class-validator';

export class UpdateConnectionDto {
  @IsOptional()
  @IsNumber()
  integrationId?: number;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsBoolean()
  status?: boolean;

  @IsOptional()
  @IsObject()
  connectionData?: Record<string, any>;

  @IsOptional()
  @IsNumber()
  updatedByUserId?: number;
}
