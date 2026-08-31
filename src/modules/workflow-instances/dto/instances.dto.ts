import { IsInt, IsNumber, IsPositive, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class GetInstancesDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;
}

export class GetInstanceByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  instanceId: number;
}

export class DeleteInstanceDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  instanceId: number;
}

export class GetInstanceByRefUuidDto {
  @IsString()
  workflowInstanceRefUuid: string;
}

export class RestartInstanceDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowInstanceId: number;
}

export class InstanceRefDto {
  @IsNumber()
  workflowInstanceId: number;

  @IsString()
  refCode: string;

  @IsString()
  refUuid: string;
}
