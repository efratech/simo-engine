import { IsInt, IsObject, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateHookSubmissionDto {
  @IsInt()
  hookId: number;

  @IsObject()
  dataJson: Record<string, any>;

  @IsOptional()
  @IsString()
  dataOriginal?: string;

  @IsOptional()
  @IsString()
  dataFormat?: string;

  @IsOptional()
  @IsInt()
  createdByUserId?: number;
}

export class UpdateHookSubmissionDto {
  @IsOptional()
  @IsInt()
  status?: number;

  @IsOptional()
  @IsInt()
  updatedByUserId?: number;
}

export class GetHookSubmissionsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  hookId?: number;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  rowsPerPage?: string;

  @IsOptional()
  @IsString()
  paginated?: string;

  @IsOptional()
  @IsString()
  includeDeleted?: string;

  @IsOptional()
  @IsString()
  onlyDeleted?: string;
}
