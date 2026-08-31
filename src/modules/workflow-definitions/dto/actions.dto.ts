import { Type } from 'class-transformer';
import { IsInt, IsPositive, IsString } from 'class-validator';

export class UpdateActionDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  actionId: number;
}

export class GetActionByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  actionId: number;
}

export class GetActionByCodeDto {
  @IsString()
  code: string;
}

export class GetActionGroupByCodeDto {
  @IsString()
  workflowGroupCode: string;
}
