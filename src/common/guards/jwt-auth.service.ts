import { Injectable } from '@nestjs/common';
import * as JWT from 'jsonwebtoken';
import { generateApiToken } from '../helpers/apiToken';

@Injectable()
export class ApiJwtService {
  private readonly secretKey = process.env.APP_JWT_SECRET!;

  async generateApiJWT({
    kid,
    data,
  }: {
    kid: string;
    data?: { [key: string]: any };
  }): Promise<string> {
    return generateApiToken({ kid, data });
  }

  async verifyApiJWT(token: string): Promise<any> {
    return JWT.verify(token, this.secretKey);
  }
}
