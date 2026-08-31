import { IsInt, IsNumber, IsOptional, IsPositive } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateVersionDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;

  @IsNumber()
  version: number;

  @IsNumber()
  publishStatus: number;

  @IsOptional()
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowFileId: number;

  @IsOptional()
  @Type(() => Date)
  publishedAt?: Date;

  @IsOptional()
  @Type(() => Date)
  archivedAt?: Date;
}

export class GetVersionDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;
}

export class UpdateVersionDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowVersionId: number;

  @IsOptional()
  @Type(() => Date)
  publishedAt?: Date;

  @IsOptional()
  @Type(() => Date)
  archivedAt?: Date;
}

export class DeleteVersionDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowVersionId: number;
}
