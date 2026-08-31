import {
  Injectable,
  NestMiddleware,
  UnauthorizedException,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class LoggerMiddleware implements NestMiddleware {
  constructor(private readonly jwtService: JwtService) {}

  use(req: Request, res: Response, next: NextFunction) {
    if (req.method === 'OPTIONS') {
      return next();
    }

    const token = req.headers['authorization']?.split(' ')[1];
    if (!token) {
      throw new UnauthorizedException('No token provided');
    }
    try {
      this.jwtService.verify(token, {
        secret: process.env.simo_JWT_SECRET,
        clockTolerance: 600,
      });
      next();
    } catch (error: any) {
      console.error('JWT verification failed:', error);
      throw new UnauthorizedException('Invalid token');
    }
    // next();
  }
}
