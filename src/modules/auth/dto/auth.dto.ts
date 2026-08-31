import {
  IsString,
  IsNumber,
  IsOptional,
  IsEmail,
  IsObject,
} from 'class-validator';

export class FindUserByUuidDto {
  @IsString()
  uuid: string;
}

export class FindUserByCredentialsDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;
}

export class CreateAuthSessionDto {
  @IsNumber()
  userId: number;

  @IsString()
  session: string;

  @IsOptional()
  @IsObject()
  userAgent?: string;
}

export class UpdateAuthSessionJwtDto {
  @IsString()
  session: string;

  @IsString()
  jwt: string;
}

export class DeleteAuthSessionDto {
  @IsString()
  session: string;

  @IsOptional()
  @IsNumber()
  userId?: number;
}

export class FindAuthSessionDto {
  @IsString()
  session: string;
}
