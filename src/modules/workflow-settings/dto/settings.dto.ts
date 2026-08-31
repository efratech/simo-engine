import { IsObject, IsOptional, IsString } from 'class-validator';

export class UpdateSettingsDto {
  @IsString()
  code: string;

  @IsOptional()
  value?: any;
}
