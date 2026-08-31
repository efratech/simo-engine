import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsBoolean,
  IsObject,
} from 'class-validator';

export class CreateConnectionDto {
  @IsNotEmpty()
  @IsNumber()
  integrationId: number;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsBoolean()
  status?: boolean;

  @IsNotEmpty()
  @IsObject()
  connectionData: any;

  @IsOptional()
  @IsNumber()
  createdByUserId?: number;
}
