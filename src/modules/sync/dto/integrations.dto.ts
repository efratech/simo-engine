import { IsNumber, IsOptional, IsString } from 'class-validator';

export class SyncIntegrationDto {
  @IsString()
  yaml: string;

  @IsOptional()
  @IsString()
  fileName?: string;

  @IsOptional()
  @IsNumber()
  createdByUserId?: number;

  @IsOptional()
  @IsNumber()
  updatedByUserId?: number;
}
