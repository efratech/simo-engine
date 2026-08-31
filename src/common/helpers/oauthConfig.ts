export type OAuthClientAuthMethod = 'basic' | 'body' | 'none';

export function parseOAuthParams(value: unknown): Record<string, string> {
  if (!value) return {};

  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('OAuth extra parameters must be a JSON object');
  }

  return Object.fromEntries(
    Object.entries(parsed).map(([key, entry]) => [key, String(entry)]),
  );
}

export function getOAuthClientAuthMethod(
  integrationData: Record<string, any>,
): OAuthClientAuthMethod {
  const method = integrationData.clientAuthMethod || 'body';
  if (method === 'basic' || method === 'body' || method === 'none') {
    return method;
  }

  throw new Error('clientAuthMethod must be basic, body or none');
}

export function getAuthorizationParams(
  integrationData: Record<string, any>,
): Record<string, string> {
  return parseOAuthParams(integrationData.authorizationParams);
}

export function getTokenRequestParams(
  integrationData: Record<string, any>,
): Record<string, string> {
  return parseOAuthParams(integrationData.tokenRequestParams);
}

export function getRefreshTokenParams(
  integrationData: Record<string, any>,
): Record<string, string> {
  return parseOAuthParams(integrationData.refreshTokenParams);
}

export function getOAuthTokenExpiresAt(
  tokens: Record<string, any>,
): Date | null {
  if (tokens.expiry_date) return new Date(tokens.expiry_date);

  if (tokens.expires_in) {
    return new Date(Date.now() + Number(tokens.expires_in) * 1000);
  }

  const accessToken = tokens.access_token;
  if (typeof accessToken !== 'string') return null;

  try {
    const payload = JSON.parse(
      Buffer.from(accessToken.split('.')[1], 'base64url').toString('utf8'),
    );

    return payload.exp ? new Date(Number(payload.exp) * 1000) : null;
  } catch {
    return null;
  }
}

export function applyOAuthClientAuthentication(
  method: OAuthClientAuthMethod,
  clientId: string,
  clientSecret: string,
  body: URLSearchParams,
  headers: Record<string, string>,
) {
  if (method === 'basic') {
    headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
    return;
  }

  body.set('client_id', clientId);
  if (method === 'body') body.set('client_secret', clientSecret);
}
