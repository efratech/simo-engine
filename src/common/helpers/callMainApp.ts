import axios from 'axios';
import { Logger } from '@nestjs/common';
import { generateApiToken } from './apiToken';

const logger = new Logger('callMainApp');
const APP_HOST = process.env.APP_HOST;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

interface FetchDataOptions {
  url: string;
  method: HttpMethod;
  token?: string;
  kid?: string;
  tokenData?: { [key: string]: any };
  body?: object;
  appHost?: string;
}

type FetchResponse<T = any> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export async function callMainApp({
  url,
  method,
  token,
  kid,
  tokenData,
  body,
  appHost,
}: FetchDataOptions): Promise<FetchResponse> {
  const host = appHost ?? APP_HOST;
  if (!host) {
    throw new Error(
      'No host provided: APP_HOST env and appHost param are both unset',
    );
  }
  url = `${host}${url}`;

  try {
    const authToken = token ?? generateApiToken({ kid, data: tokenData });

    const response = await axios({
      url,
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      data: body,
    });

    return { ok: true, data: response.data };
  } catch (error: any) {
    let errorStr: string;

    if (axios.isAxiosError(error) && !error.response) {
      // No HTTP response → network/connection error (e.g. main app is off)
      errorStr = `Connection error: ${resolveNetworkError(error, url)}`;
    } else {
      const message =
        error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        'An unexpected error occurred.';

      errorStr = `HTTP error! Status: ${error.response?.status} - ${message}`;
    }

    logger.error(`callMainApp [${method} ${url}]: ${errorStr}`);

    return { ok: false, error: errorStr };
  }
}

function resolveNetworkError(error: any, url: string): string {
  if (error.code === 'ECONNREFUSED') {
    return `Connection refused to ${error.config?.url ?? url}`;
  }

  const cause = error.cause ?? error;
  if (cause instanceof AggregateError) {
    return cause.errors.map((e: Error) => e.message).join('; ');
  }

  return error.message || error.code || 'Unknown network error';
}
