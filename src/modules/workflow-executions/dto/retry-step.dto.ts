import { IsInt, IsPositive } from 'class-validator';
import { Type } from 'class-transformer';

export class RetryStepDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowInstanceId: number;

  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowInstanceStepId: number;

  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowInstanceTokenId: number;
}
