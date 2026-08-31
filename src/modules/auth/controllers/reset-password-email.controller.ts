import { Body, Controller, Post } from '@nestjs/common';
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { ResetPasswordEmailService } from '../services/reset-password-email.service';

class SendResetPasswordEmailDto {
  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  path?: string;
}

@Controller('auth')
export class ResetPasswordEmailController {
  constructor(private readonly service: ResetPasswordEmailService) {}

  @Post('send-reset-password-email')
  send(@Body() dto: SendResetPasswordEmailDto) {
    return this.service.send(dto.email, dto.path);
  }
}
