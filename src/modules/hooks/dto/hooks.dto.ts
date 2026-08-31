import { IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateHookDto {
  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsInt()
  createdByUserId: number;
}

export class UpdateHookDto {
  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  workflowEventMessageCode?: string;

  @IsOptional()
  @IsInt()
  updatedByUserId?: number;
}

export class GetHooksDto {
  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  rowsPerPage?: string;

  @IsOptional()
  @IsString()
  search?: string;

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

export class RegenerateTokenDto {
  @IsOptional()
  @IsInt()
  updatedByUserId?: number;
}
