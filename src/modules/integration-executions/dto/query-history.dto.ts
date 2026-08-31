import { IsOptional, IsInt, IsString, IsBooleanString } from 'class-validator';

export class QueryHistoryDto {
  @IsOptional()
  @IsInt()
  page?: number;

  @IsOptional()
  @IsInt()
  rowsPerPage?: number;

  @IsOptional()
  paginated?: boolean;

  @IsOptional()
  @IsInt()
  integrationId?: number;

  @IsOptional()
  @IsInt()
  connectionId?: number;

  @IsOptional()
  @IsInt()
  integrationActionId?: number;

  @IsOptional()
  @IsString()
  integrationType?: string;

  @IsOptional()
  @IsBooleanString()
  status?: string;

  @IsOptional()
  @IsString()
  search?: string;
}
