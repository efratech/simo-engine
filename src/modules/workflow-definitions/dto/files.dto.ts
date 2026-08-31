import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';

export class FileDto {
  @IsString()
  name: string;

  @IsString()
  content: string;
}

export class FileParamDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  fileId: number;
}

export class GetDefaultTemplateQueryDto {
  @IsOptional()
  @IsString()
  workflowRef: string;

  @IsString()
  @IsNotEmpty()
  defaultTemplateType: string;
}
