import { IsOptional, IsNumber, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class QueryConnectionsDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  rowsPerPage?: number;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  paginated?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  integrationId?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  status?: number;
}
