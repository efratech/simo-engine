import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import decrypt from 'src/common/helpers/decrypt';
import encrypt from 'src/common/helpers/encrypt';
import { jwtDecode } from 'jwt-decode';
import * as JWT from 'jsonwebtoken';
import {
  applyOAuthClientAuthentication,
  getAuthorizationParams,
  getOAuthClientAuthMethod,
  getOAuthTokenExpiresAt,
  getTokenRequestParams,
} from 'src/common/helpers/oauthConfig';

@Injectable()
export class ConnectionsOAuthService {
  private readonly logger = new Logger(ConnectionsOAuthService.name);

  constructor(private prisma: PrismaService) {}

  async getOAuthRedirect(uuid: string): Promise<string> {
    if (!uuid) throw new BadRequestException('Missing uuid');

    const connection = await this.prisma.integrationConnection.findUnique({
      where: { uuid },
      include: { integration: true },
    });
    if (!connection) {
      throw new NotFoundException(`Connection with uuid ${uuid} not found`);
    }

    const data = (connection.integration?.integrationData || {}) as Record<
      string,
      any
    >;
    if (!data.clientId || !data.redirectUri || !data.authUrl) {
      throw new BadRequestException(
        'Missing OAuth2 configuration in integration data',
      );
    }

    const redirect = new URL(data.authUrl);
    redirect.searchParams.set('client_id', decrypt(data.clientId));
    redirect.searchParams.set('redirect_uri', data.redirectUri);
    redirect.searchParams.set('response_type', 'code');
    if (!process.env.APP_JWT_SECRET) {
      throw new Error('APP_JWT_SECRET is required for OAuth state');
    }
    redirect.searchParams.set(
      'state',
      JWT.sign({ uuid: connection.uuid }, process.env.APP_JWT_SECRET, {
        expiresIn: '10m',
      }),
    );

    if (data.scope) redirect.searchParams.set('scope', data.scope);
    for (const [key, value] of Object.entries(getAuthorizationParams(data))) {
      redirect.searchParams.set(key, value);
    }

    return redirect.toString();
  }

  async handleCallback(code: string, stateRaw?: string): Promise<string> {
    if (!code) throw new BadRequestException('Missing code');
    if (!stateRaw) throw new BadRequestException('Missing OAuth state');

    let state: JWT.JwtPayload;
    try {
      if (!process.env.APP_JWT_SECRET) throw new Error('APP_JWT_SECRET is missing');
      state = JWT.verify(stateRaw, process.env.APP_JWT_SECRET) as JWT.JwtPayload;
    } catch {
      throw new BadRequestException('Invalid or expired OAuth state');
    }
    if (!state.uuid) throw new BadRequestException('Missing uuid in state');

    const connection = await this.prisma.integrationConnection.findUnique({
      where: { uuid: state.uuid },
      include: { integration: true },
    });
    if (!connection) {
      throw new NotFoundException(`Connection with uuid ${state.uuid} not found`);
    }

    const data = (connection.integration?.integrationData || {}) as Record<
      string,
      any
    >;
    const clientAuthMethod = getOAuthClientAuthMethod(data);
    if (
      !data.clientId ||
      (clientAuthMethod !== 'none' && !data.clientSecret) ||
      !data.redirectUri ||
      !data.tokenUrl
    ) {
      throw new BadRequestException('Missing OAuth2 token configuration');
    }

    const clientId = decrypt(data.clientId);
    const clientSecret = data.clientSecret ? decrypt(data.clientSecret) : '';
    const body = new URLSearchParams({
      code,
      redirect_uri: data.redirectUri,
      grant_type: 'authorization_code',
      ...getTokenRequestParams(data),
    });
    const headers: Record<string, string> = {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    };
    applyOAuthClientAuthentication(
      clientAuthMethod,
      clientId,
      clientSecret,
      body,
      headers,
    );

    const tokenResponse = await fetch(data.tokenUrl, {
      method: 'POST',
      headers,
      body: body.toString(),
    });
    if (!tokenResponse.ok) {
      throw new Error(`OAuth token exchange failed: ${await tokenResponse.text()}`);
    }

    const tokens = (await tokenResponse.json()) as Record<string, any>;
    if (!tokens.access_token) {
      throw new BadRequestException('Token exchange did not return access_token');
    }

    let userInfo: any;
    if (data.userInfoUrl) {
      const response = await fetch(data.userInfoUrl, {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (response.ok) userInfo = await response.json();
    } else if (tokens.id_token) {
      try {
        userInfo = jwtDecode(tokens.id_token);
      } catch {
        this.logger.warn(`Could not decode id_token for connection ${state.uuid}`);
      }
    }

    const existingData =
      (connection.connectionData as Record<string, any> | null) ?? {};
    await this.prisma.integrationConnection.update({
      where: { uuid: state.uuid },
      data: {
        connectionData: {
          ...existingData,
          accessToken: encrypt(tokens.access_token),
          refreshToken: tokens.refresh_token
            ? encrypt(tokens.refresh_token)
            : existingData.refreshToken,
          expiresAt: getOAuthTokenExpiresAt(tokens),
          tokenType: tokens.token_type || 'Bearer',
          connectedAt: new Date(),
          ...(userInfo ? { userData: userInfo } : {}),
        },
        status: true,
        updatedAt: new Date(),
      },
    });

    return `<html><body><script>
      window.opener?.postMessage({ type: 'oauth-auth-success' }, '*');
      window.close();
    </script></body></html>`;
  }
}
