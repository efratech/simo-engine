import { IsInt, IsPositive } from 'class-validator';
import { Type } from 'class-transformer';

export class GetInstanceStepsDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  instanceId: number;
}

export class UpdateInstanceStepDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  instanceStepId: number;
}
