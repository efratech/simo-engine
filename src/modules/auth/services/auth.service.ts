import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CreateAuthSessionDto,
  DeleteAuthSessionDto,
  FindAuthSessionDto,
  FindUserByCredentialsDto,
  FindUserByUuidDto,
  UpdateAuthSessionJwtDto,
} from '../dto/auth.dto';
import * as bcrypt from 'bcrypt';
import * as JWT from 'jsonwebtoken';
import { VerifyTokenDto } from '../dto/verify-token.dto';
import { RealtimeService } from 'src/modules/realtime/services/realtime.service';

@Injectable()
export class AuthSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtimeService: RealtimeService,
  ) {}

  async findUserByUuid({ uuid }: FindUserByUuidDto) {
    const user = await this.prisma.user.findFirst({ where: { uuid } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  verifyPublicToken({ token }: VerifyTokenDto): { email: string | null } {
    if (!process.env.PUBLIC_JWT_SECRET) {
      throw new Error(
        "Secret JWT key is required. Set 'PUBLIC_JWT_SECRET' on .env file",
      );
    }

    try {
      const decoded = JWT.verify(token, process.env.PUBLIC_JWT_SECRET) as {
        email: string;
      };
      return { email: decoded.email };
    } catch (error) {
      return { email: null };
    }
  }

  async findUserByCredentials({ email, password }: FindUserByCredentialsDto) {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email } },
    });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const matches = await bcrypt.compare(password, user.password);
    if (!matches)
      throw new UnauthorizedException('Invalid password credentials');

    return user;
  }

  async findSession({ session }: FindAuthSessionDto) {
    return this.prisma.authSession.findFirst({ where: { session } });
  }

  async reset(token: string, password: string) {
    if (!process.env.PUBLIC_JWT_SECRET) {
      throw new InternalServerErrorException('Secret key is missing');
    }

    let decodedEmail: string;
    try {
      const decoded = JWT.verify(token, process.env.PUBLIC_JWT_SECRET) as {
        email: string;
      };

      decodedEmail = decoded.email;
    } catch {
      throw new ForbiddenException('Access denied');
    }

    const existingUser = await this.prisma.user.findFirst({
      where: { email: { equals: decodedEmail, mode: 'insensitive' } },
    });

    if (!existingUser) {
      throw new NotFoundException('User not found');
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const updatedUser = await this.prisma.user.update({
      data: { password: hashedPassword },
      where: { id: existingUser.id },
    });

    // Invalidate all existing sessions on password reset
    await this.prisma.authSession.deleteMany({
      where: { userId: existingUser.id },
    });

    const { password: _omit, ...userData } = updatedUser;
    return userData;
  }

  async createSession({ userId, session, userAgent }: CreateAuthSessionDto) {
    // Clean up any stale session with the same UUID first
    await this.prisma.authSession.deleteMany({ where: { session } });

    return this.prisma.authSession.create({
      data: { userId, jwt: '', session, userAgent },
    });
  }

  async updateSessionJwt({ session, jwt }: UpdateAuthSessionJwtDto) {
    const auth = await this.prisma.authSession.findFirst({
      where: { session },
    });
    if (auth && !auth.jwt) {
      await this.prisma.authSession.update({
        data: { jwt },
        where: { id: auth.id },
      });
    }
  }

  async deleteSession({ session }: DeleteAuthSessionDto) {
    await this.prisma.authSession.deleteMany({
      where: {
        session,
      },
    });
    this.realtimeService.emit('user-session-logout', { session: session });
  }
}
