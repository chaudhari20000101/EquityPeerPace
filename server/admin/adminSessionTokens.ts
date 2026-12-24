import crypto from 'node:crypto';
import type { Request } from 'express';
import { timingSafeStringEqual } from './adminTokenHelpers.ts';

export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export type AdminAuthMode = 'env_passcode' | 'claimed' | 'needs_bootstrap';

export interface AuthenticatedUserIdentity {
  kind: 'firebase' | 'admin';
  uid: string;
  email: string | null;
  name: string | null;
  emailVerified: boolean;
}

export interface RequestAdminVerification {
  authenticated: boolean;
  method: 'firebase_google' | 'passcode' | 'none';
  email?: string;
}

interface AdminSessionPayload {
  role: 'admin';
  iat: number;
  exp: number;
}

export function issueAdminSessionToken(
  signingSecret: Buffer,
  nowMs = Date.now(),
): { token: string; expiresAt: string } {
  const payload: AdminSessionPayload = {
    role: 'admin',
    iat: nowMs,
    exp: nowMs + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', signingSecret)
    .update(encodedPayload)
    .digest('base64url');

  return {
    token: `${encodedPayload}.${sig}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

export function verifyAdminSessionToken(
  signingSecret: Buffer,
  token: string | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return false;

  const expectedSig = crypto
    .createHmac('sha256', signingSecret)
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeStringEqual(providedSig, expectedSig)) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as Partial<AdminSessionPayload>;
    return (
      payload.role === 'admin' &&
      typeof payload.exp === 'number' &&
      payload.exp > nowMs
    );
  } catch {
    return false;
  }
}

export function extractRequestBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([^\s]+)$/i);
  return match ? match[1] : null;
}
