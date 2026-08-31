import { IsNotEmpty, IsString, IsNumber } from 'class-validator';

export class CreateFileDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsNotEmpty()
  @IsString()
  mimeType: string;

  @IsNotEmpty()
  @IsNumber()
  size: number;

  @IsNotEmpty()
  content: Buffer;

  @IsNotEmpty()
  @IsNumber()
  createdByUserId: number;
}
