import { Module } from '@nestjs/common';
import { AuthSessionService } from './services/auth.service';
import { AuthSessionController } from './controllers/auth.controller';
import { PrismaModule } from '../../prisma/prisma.module';
import { ResetPasswordEmailController } from './controllers/reset-password-email.controller';
import { ResetPasswordEmailService } from './services/reset-password-email.service';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [PrismaModule, RealtimeModule],
  controllers: [AuthSessionController, ResetPasswordEmailController],
  providers: [AuthSessionService, ResetPasswordEmailService],
  exports: [AuthSessionService, ResetPasswordEmailService],
})
export class AuthModule {}
