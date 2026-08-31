import { IsEmail } from 'class-validator';

export class FindProfileDto {
  @IsEmail()
  email: string;
}
