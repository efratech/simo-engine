import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateCronJobDto {
  @IsString()
  name: string;

  @IsString()
  cronTime: string;

  @IsString()
  callbackType: string;
}

export class CreateIntervalJobDto {
  @IsString()
  name: string;

  @IsNumber()
  milliseconds: number;

  @IsString()
  callbackType: string;
}

export class CreateTimeoutJobDto {
  @IsString()
  name: string;

  @IsNumber()
  milliseconds: number;

  @IsString()
  callbackType: string;
}

export class DeleteJobParamsDto {
  @IsIn(['cron', 'interval', 'timeout'], {
    message: 'Type must be one of: cron, interval, timeout',
  })
  type: 'cron' | 'interval' | 'timeout';

  @IsString()
  name: string;
}

export class JobExistsParamsDto {
  @IsIn(['cron', 'interval', 'timeout'], {
    message: 'Type must be one of: cron, interval, timeout',
  })
  type: 'cron' | 'interval' | 'timeout';

  @IsString()
  name: string;
}

export class StopJobParamsDto {
  @IsIn(['cron', 'interval', 'timeout'], {
    message: 'Type must be one of: cron, interval, timeout',
  })
  type: 'cron' | 'interval' | 'timeout';

  @IsString()
  name: string;
}

export class StartJobParamsDto {
  @IsIn(['cron', 'interval', 'timeout'], {
    message: 'Type must be one of: cron, interval, timeout',
  })
  type: 'cron' | 'interval' | 'timeout';

  @IsString()
  @MinLength(1, { message: 'Job name cannot be empty' })
  name: string;
}

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

export class CreatePersistedCronJobDto {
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
  method: (typeof HTTP_METHODS)[number];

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

export class UpdatePersistedCronJobDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  url?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @IsIn(HTTP_METHODS)
  method?: (typeof HTTP_METHODS)[number];

  @IsOptional()
  @IsString()
  @MinLength(1)
  frequency?: string;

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

export class DeletePersistedCronJobHistoryDto {
  @Transform(({ value }) => Number(value))
  @IsNumber()
  @IsPositive()
  olderThan: number;
}
