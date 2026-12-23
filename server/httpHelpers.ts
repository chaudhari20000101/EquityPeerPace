import type { Request, Response } from 'express';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const gzipAsync = promisify(gzip);

export async function sendJsonCompressed(
  req: Request,
  res: Response,
  payload: unknown,
): Promise<void> {
  const json = JSON.stringify(payload);
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (json.length >= 16_384 && /\bgzip\b/i.test(acceptEncoding)) {
    const compressed = await gzipAsync(Buffer.from(json, 'utf8'));
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.send(compressed);
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.send(json);
}

export function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isRateLimitedMessage(msg: string): boolean {
  return /\b429\b|rate[- ]?limit/i.test(msg);
}

export function parseRangeParam(raw: unknown): '1y' | '3y' | '5y' | '10y' {
  const allowed = new Set(['1y', '3y', '5y', '10y']);
  return typeof raw === 'string' && allowed.has(raw)
    ? (raw as '1y' | '3y' | '5y' | '10y')
    : '5y';
}
