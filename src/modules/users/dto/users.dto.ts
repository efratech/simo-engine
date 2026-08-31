import {
  IsBoolean,
  IsBooleanString,
  IsEmail,
  IsInt,
  IsNumberString,
  IsOptional,
  IsPositive,
  IsString,
  IsStrongPassword,
} from 'class-validator';
import { Type } from 'class-transformer';

export class GetUsersDto {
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
}

export class GetUsersByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  id: number;
}

export class changePasswordDto {
  @IsString()
  @Type(() => String)
  uuid: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsStrongPassword()
  password: string;
}

export class CreateUsersDto {
  @IsString()
  firstName: string;

  @IsString()
  lastName: string;

  @IsString()
  email: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  password: string;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  languageId?: number;
}

export class UpdateUsersDto {
  @IsString()
  name?: string;

  @IsString()
  firstName: string;

  @IsString()
  lastName: string;

  @IsString()
  email: string;

  @IsString()
  phone?: string;

  @IsString()
  password: string;

  @IsBoolean()
  active: boolean;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  languageId?: number;
}
