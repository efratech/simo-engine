import * as JWT from 'jsonwebtoken';
import { JWT_KID } from '../types/jwt-guard.types';

export function generateApiToken({
  kid = JWT_KID.WORKFLOW,
  data,
}: {
  kid?: string;
  data?: { [key: string]: any };
} = {}): string {
  return JWT.sign(
    { data: { internal: true, success: true, userId: 1, ...data } },
    process.env.APP_JWT_SECRET as string,
    { expiresIn: 30, header: { alg: 'HS256', kid } },
  );
}
