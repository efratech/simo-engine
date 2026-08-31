import { Type } from 'class-transformer';
import {
  IsInt,
  IsPositive,
  IsString,
  IsBoolean,
  IsNumber,
  IsNotEmpty,
  IsArray,
  ValidateNested,
  isString,
} from 'class-validator';
import { IsOptional, IsNumberString, IsBooleanString } from 'class-validator';

export class DefaultWorkflowItemDto {
  @IsString()
  @IsNotEmpty()
  xmlContent: string;

  @IsString()
  @IsNotEmpty()
  code: string;

  @IsString()
  @IsNotEmpty()
  workflowName: string;

  @IsBoolean()
  @IsOptional()
  displayInstances?: boolean;

  @IsBoolean()
  @IsOptional()
  deleteOldInstances?: boolean;

  @IsNumber()
  @IsOptional()
  maxNoOfInstances?: number;
}

export class DefaultWorkflowsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DefaultWorkflowItemDto)
  defaultWorkflows: DefaultWorkflowItemDto[];
}

export class PublishWorkflow {
  @IsString()
  xml: string;

  @IsInt()
  @IsPositive()
  workflowId: number;

  @IsBoolean()
  @IsOptional()
  published: boolean;
}

export class DuplicateWorkflowDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;

  @IsOptional()
  @IsInt()
  userId?: number;
}

export class DeleteWorkflowDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;
}

export class GetWorkflowsDto {
  @IsOptional()
  @IsNumberString()
  page?: string;

  @IsOptional()
  @IsNumberString()
  rowsPerPage?: string;

  @IsOptional()
  search?: string;

  @IsOptional()
  @IsBooleanString()
  paginated?: string;

  @IsOptional()
  @IsBooleanString()
  onlyDeleted?: string;

  @IsOptional()
  @IsBooleanString()
  message?: string;

  @IsOptional()
  refCode?: string;
}

export class GetWorkflowsMessageStartEventDto {
  @IsString()
  refCode: string;

  @IsOptional()
  @IsNumberString()
  page?: string;

  @IsOptional()
  @IsNumberString()
  rowsPerPage?: string;

  @IsOptional()
  @IsBooleanString()
  paginated?: string;
}

export class GetWorkflowByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;
}

export class GetWorkflowByCodeDto {
  @IsString()
  code: string;
}

export class GetWorkflowByRefUuidDto {
  @IsString()
  refUuid: string;
}

export class RestoreWorkflowDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;
}

export class DiscardWorkflowDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;
}

export class SaveWorkflowDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  workflowId: number;

  @IsString()
  @IsNotEmpty()
  xml: string;
}
