import { IsEnum, IsInt, IsObject, IsOptional, Min } from 'class-validator';
import { TableConfigViewType } from '../types/types'; // adjust to wherever this enum lives

export class SaveTableConfigDto {
  @IsInt()
  userId!: number;

  @IsObject()
  state!: Record<string, any>;

  @IsOptional()
  @IsEnum(TableConfigViewType)
  viewType?: TableConfigViewType;

  @IsOptional()
  @IsInt()
  @Min(0)
  refreshInterval?: number | null;
}
