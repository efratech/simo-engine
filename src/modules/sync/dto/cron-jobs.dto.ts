import { Type } from 'class-transformer';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type CronHttpMethod = (typeof HTTP_METHODS)[number];

export class RegisterCronJobDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  url: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsIn(HTTP_METHODS)
  method: CronHttpMethod;

  @IsString()
  @MinLength(1)
  frequency: string;

  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  status?: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class SyncCronJobsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RegisterCronJobDto)
  cronJobs: RegisterCronJobDto[];
}
