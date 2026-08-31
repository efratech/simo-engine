import { IsNotEmpty, IsString, IsOptional, IsObject } from 'class-validator';
import { Transform } from 'class-transformer';

export class ExecuteDto {
  @Transform(({ value }) => String(value))
  @IsNotEmpty()
  @IsString()
  actionId: string;

  @IsNotEmpty()
  @IsString()
  connectionUuid: string;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;
}
