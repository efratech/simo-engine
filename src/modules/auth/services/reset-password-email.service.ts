import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import * as JWT from 'jsonwebtoken';

@Injectable()
export class ResetPasswordEmailService {
  private readonly logger = new Logger(ResetPasswordEmailService.name);

  async send(
    email: string,
    path?: string,
  ): Promise<{ success: boolean; error?: string }> {
    if (!process.env.PUBLIC_JWT_SECRET) {
      this.logger.error('PUBLIC_JWT_SECRET not configured');
      return { success: false, error: 'PUBLIC_JWT_SECRET not configured' };
    }

    if (!process.env.EMAIL || !process.env.EMAIL_PASSWORD) {
      this.logger.error('Email credentials not configured');
      return { success: false, error: 'Email credentials not configured' };
    }

    const token = JWT.sign({ email }, process.env.PUBLIC_JWT_SECRET, {
      expiresIn: '5m',
    });

    const resetLink = `${process.env.CONSOLE_HOST}${path || '/auth/reset-password/'}?token=${token}`;

    const transporter = nodemailer.createTransport({
      ...(!process.env.EMAIL_HOSTNAME
        ? { service: 'gmail' }
        : {
            host: process.env.EMAIL_HOSTNAME,
            port: 465,
            secure: true,
            tls: { rejectUnauthorized: true },
          }),
      auth: {
        user: process.env.EMAIL,
        pass: process.env.EMAIL_PASSWORD,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    });

    try {
      this.logger.log(`Sending reset password email to ${email}`);

      const info = await transporter.sendMail({
        from: process.env.EMAIL,
        to: email,
        subject: 'Reset your password',
        text: `Reset link (debug): ${resetLink}`,
        html: `<p>Click the link below to reset your password:</p><p><a href="${resetLink}">${resetLink}</a></p><p>This link expires in 5 minutes.</p>`,
      });

      this.logger.log(`Email sent: ${info.messageId}`, info.accepted);

      return { success: (info.accepted?.length ?? 0) > 0 };
    } catch (error) {
      this.logger.error('Failed to send reset password email', error);
      return { success: false, error: (error as Error).message };
    }
  }
}
