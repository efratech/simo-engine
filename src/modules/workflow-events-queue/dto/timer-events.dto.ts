import { Type } from 'class-transformer';
import { IsInt, IsPositive } from 'class-validator';

export class GetTimerByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  timerId: number;
}

export class GetTimerByWorkflowIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;
}

export class DeleteTimerDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;
}

export class UpdateTimerDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  timerId: number;
}
