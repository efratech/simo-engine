import { IsOptional, IsString, IsNumber } from 'class-validator';

export class UpdateFileDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @IsNumber()
  size?: number;

  @IsOptional()
  content?: Buffer;

  @IsOptional()
  @IsNumber()
  updatedByUserId?: number;
}
