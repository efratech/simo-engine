import { IsInt, IsOptional, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class GetSettingsByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  id: number;
}

export class CreateSettingsDto {
  @IsString()
  name: string;
}

export class UpdateSettingsDto {
  @IsString()
  @IsOptional()
  name?: string;
}
