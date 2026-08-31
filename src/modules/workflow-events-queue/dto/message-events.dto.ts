import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
} from 'class-validator';

export class GetMessageByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  messageId: number;
}

export class GetMessageByCodeDto {
  @IsString()
  code: string;
}

export class GetMessagesByCodesDto {
  @IsArray()
  @IsString({ each: true })
  codes: string[];
}

export class CreateMessageDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  @IsNumber()
  @IsNotEmpty()
  workflowId: number;

  @IsOptional()
  dataStructure?: any;
}
