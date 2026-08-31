import { Request } from 'express';

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function extractRequestIp(req: Request): string | undefined {
  const forwarded = firstHeaderValue(req.headers['x-forwarded-for']);
  const realIp = firstHeaderValue(req.headers['x-real-ip']);
  const cfIp = firstHeaderValue(req.headers['cf-connecting-ip']);

  return (
    forwarded?.split(',')[0]?.trim() ||
    realIp ||
    cfIp ||
    req.ip ||
    req.socket?.remoteAddress ||
    undefined
  );
}

export function parseUserAgent(userAgent = '') {
  const browser = (() => {
    if (/Edg\//.test(userAgent)) return { name: 'Edge', version: userAgent.match(/Edg\/([\d.]+)/)?.[1] };
    if (/OPR\//.test(userAgent)) return { name: 'Opera', version: userAgent.match(/OPR\/([\d.]+)/)?.[1] };
    if (/Chrome\//.test(userAgent)) return { name: 'Chrome', version: userAgent.match(/Chrome\/([\d.]+)/)?.[1] };
    if (/Firefox\//.test(userAgent)) return { name: 'Firefox', version: userAgent.match(/Firefox\/([\d.]+)/)?.[1] };
    if (/Version\/[\d.]+.*Safari\//.test(userAgent)) return { name: 'Safari', version: userAgent.match(/Version\/([\d.]+)/)?.[1] };
    return { name: userAgent ? 'Unknown' : undefined, version: undefined };
  })();

  const os = (() => {
    if (/Windows NT 10/.test(userAgent)) return { name: 'Windows', version: '10/11' };
    if (/Windows NT 6\.3/.test(userAgent)) return { name: 'Windows', version: '8.1' };
    if (/Windows NT 6\.2/.test(userAgent)) return { name: 'Windows', version: '8' };
    if (/Windows NT 6\.1/.test(userAgent)) return { name: 'Windows', version: '7' };
    if (/Android/.test(userAgent)) return { name: 'Android', version: userAgent.match(/Android ([\d.]+)/)?.[1] };
    if (/iPhone|iPad|iPod/.test(userAgent)) return { name: 'iOS', version: userAgent.match(/OS ([\d_]+)/)?.[1]?.replace(/_/g, '.') };
    if (/Mac OS X/.test(userAgent)) return { name: 'macOS', version: userAgent.match(/Mac OS X ([\d_]+)/)?.[1]?.replace(/_/g, '.') };
    if (/Linux/.test(userAgent)) return { name: 'Linux', version: undefined };
    return { name: undefined, version: undefined };
  })();

  const engine = (() => {
    if (/AppleWebKit\//.test(userAgent)) return { name: 'WebKit', version: userAgent.match(/AppleWebKit\/([\d.]+)/)?.[1] };
    if (/Gecko\//.test(userAgent) && /Firefox\//.test(userAgent)) return { name: 'Gecko', version: userAgent.match(/Gecko\/([\d.]+)/)?.[1] };
    return { name: undefined, version: undefined };
  })();

  return {
    browser,
    os,
    engine,
    ua: userAgent,
  };
}

export function getRequestMetadata(req: Request) {
  const userAgent = firstHeaderValue(req.headers['user-agent']) || '';
  const userAgentData = parseUserAgent(userAgent);

  return {
    ip: extractRequestIp(req),
    browser: userAgentData.browser.name || undefined,
    userAgentData,
  };
}
