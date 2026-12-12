import { rateLimit, ipKeyGenerator, type Options } from 'express-rate-limit';
import type { Request } from 'express';

/**
 * Rate limiter that also works on serverless hosts (Netlify/Vercel), where Express may not
 * see a socket address. Falls back to the host's client-IP headers.
 */
function clientKey(req: Request): string {
  const header = req.headers['x-nf-client-connection-ip'] ?? req.headers['x-real-ip'] ?? req.headers['x-forwarded-for'];
  const ip = req.ip ?? (Array.isArray(header) ? header[0] : header?.split(',')[0]?.trim()) ?? '0.0.0.0';
  return ipKeyGenerator(ip);
}

export function createLimiter(options: Partial<Options>) {
  return rateLimit({
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: clientKey,
    validate: { ip: false },
    ...options,
  });
}
