import decrypt from './decrypt';
import encrypt from './encrypt';
import axios from 'axios';
import { Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  applyOAuthClientAuthentication,
  getOAuthClientAuthMethod,
  getOAuthTokenExpiresAt,
  getRefreshTokenParams,
} from './oauthConfig';

const logger = new Logger('getAccessTokenWithRefresh');

export async function getAccessTokenWithRefresh(
  prisma: PrismaService,
  uuid: string,
): Promise<string> {
  const connection = await prisma.integrationConnection.findUnique({
    where: { uuid },
    include: { integration: true },
  });
  if (!connection) throw new Error('Connection not found');

  const connectionData = (connection.connectionData || {}) as Record<
    string,
    any
  >;
  const integrationData = (connection.integration?.integrationData || {}) as Record<
    string,
    any
  >;
  const expiresAt = connectionData.expiresAt
    ? new Date(connectionData.expiresAt)
    : null;

  const refreshSafetyWindowMs = 60_000;
  if (
    connectionData.accessToken &&
    expiresAt &&
    expiresAt.getTime() > Date.now() + refreshSafetyWindowMs
  ) {
    return decrypt(connectionData.accessToken);
  }
  if (!connectionData.refreshToken) throw new Error('No refresh token available');
  const clientAuthMethod = getOAuthClientAuthMethod(integrationData);
  if (
    !integrationData.clientId ||
    (clientAuthMethod !== 'none' && !integrationData.clientSecret) ||
    !integrationData.tokenUrl
  ) {
    throw new Error('Missing required OAuth refresh configuration');
  }

  const clientId = decrypt(integrationData.clientId);
  const clientSecret = integrationData.clientSecret
    ? decrypt(integrationData.clientSecret)
    : '';
  const refreshToken = decrypt(connectionData.refreshToken);
  const body = new URLSearchParams({
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
    ...getRefreshTokenParams(integrationData),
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

  try {
    const { data } = await axios.post(integrationData.tokenUrl, body.toString(), {
      headers,
    });
    if (!data.access_token) throw new Error('No access token returned');

    const newRefreshToken = data.refresh_token || refreshToken;
    await prisma.integrationConnection.update({
      where: { uuid },
      data: {
        connectionData: {
          ...connectionData,
          accessToken: encrypt(data.access_token),
          refreshToken: encrypt(newRefreshToken),
          expiresAt: getOAuthTokenExpiresAt(data),
          tokenType: data.token_type || connectionData.tokenType || 'Bearer',
        },
        updatedAt: new Date(),
      },
    });

    return data.access_token;
  } catch (error: any) {
    const responseData = error?.response?.data;
    const message =
      responseData?.error_description ||
      responseData?.error ||
      error?.message ||
      'Unknown error';
    logger.error(`Token refresh failed for connection ${uuid}: ${message}`);
    throw new Error(`Token refresh failed: ${message}`);
  }
}
