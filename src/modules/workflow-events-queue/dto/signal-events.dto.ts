import { Type } from 'class-transformer';
import { IsInt, IsPositive, IsString } from 'class-validator';

export class GetSignalByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  signalId: number;
}

export class GetSignalByCodeDto {
  @IsString()
  code: string;
}

export class CreateSignalDto {
  @IsString()
  code: string;

  @IsString()
  dataStructure: any;
}
