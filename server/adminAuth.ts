import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { WorkspaceRepository } from './db/repository.ts';
import {
  createDefaultFirebaseTokenVerifier,
  DEFAULT_ADMIN_EMAIL,
  hashPasscode,
  timingSafeStringEqual,
  verifyPasscodeHash,
  type FirebaseIdTokenVerifier,
  type VerifiedFirebaseIdentity,
} from './admin/adminTokenHelpers.ts';

export {
  createDefaultFirebaseTokenVerifier,
  hashPasscode,
  verifyPasscodeHash,
  type FirebaseIdTokenVerifier,
  type VerifiedFirebaseIdentity,
};

const ADMIN_CREDENTIAL_CONFIG_KEY = 'admin_credential_scrypt_v1';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MIN_PASSCODE_LENGTH = 6;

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

export class AdminAuthService {
  private readonly repo: WorkspaceRepository;
  private readonly signingSecret: Buffer;
  private readonly envPasscodeProvider: () => string;
  private readonly adminEmailProvider: () => string;
  private readonly firebaseTokenVerifier: FirebaseIdTokenVerifier;

  constructor(
    repo: WorkspaceRepository,
    options?: {
      sessionSecret?: string;
      envPasscodeProvider?: () => string;
      adminEmailProvider?: () => string;
      firebaseTokenVerifier?: FirebaseIdTokenVerifier;
    },
  ) {
    this.repo = repo;
    const rawSecret = (options?.sessionSecret ?? process.env.ADMIN_SESSION_SECRET ?? '').trim();
    this.signingSecret = rawSecret
      ? crypto.createHash('sha256').update(rawSecret).digest()
      : crypto.randomBytes(32);
    this.envPasscodeProvider =
      options?.envPasscodeProvider ?? (() => (process.env.ADMIN_PASSCODE ?? '').trim());
    this.adminEmailProvider =
      options?.adminEmailProvider ??
      (() => (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase());
    this.firebaseTokenVerifier =
      options?.firebaseTokenVerifier ?? createDefaultFirebaseTokenVerifier();
  }

  private getEnvPasscode(): string {
    return this.envPasscodeProvider().trim();
  }

  getAdminEmail(): string {
    return this.adminEmailProvider().trim().toLowerCase();
  }

  async getMode(): Promise<AdminAuthMode> {
    if (this.getEnvPasscode().length > 0) {
      return 'env_passcode';
    }
    const storedHash = await this.repo.getConfigValue(ADMIN_CREDENTIAL_CONFIG_KEY);
    return storedHash ? 'claimed' : 'needs_bootstrap';
  }

  issueSessionToken(nowMs = Date.now()): { token: string; expiresAt: string } {
    const payload: AdminSessionPayload = {
      role: 'admin',
      iat: nowMs,
      exp: nowMs + SESSION_TTL_MS,
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(encodedPayload)
      .digest('base64url');

    return {
      token: `${encodedPayload}.${sig}`,
      expiresAt: new Date(payload.exp).toISOString(),
    };
  }

  verifySessionToken(token: string | null | undefined, nowMs = Date.now()): boolean {
    if (!token || typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 2) return false;
    const [encodedPayload, providedSig] = parts;
    if (!encodedPayload || !providedSig) return false;

    const expectedSig = crypto
      .createHmac('sha256', this.signingSecret)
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

  extractBearerToken(req: Request): string | null {
    const header = req.headers.authorization;
    if (typeof header !== 'string') return null;
    const match = header.match(/^Bearer\s+([^\s]+)$/i);
    return match ? match[1] : null;
  }

  /** Synchronous check for HMAC passcode tokens only (backward compatible helper). */
  isRequestAuthenticated(req: Request): boolean {
    const token = this.extractBearerToken(req);
    return this.verifySessionToken(token);
  }

  /**
   * Verifies either a passcode HMAC session token OR a Firebase Auth ID token
   * belonging to the verified workspace owner email.
   */
  async verifyRequestAdmin(req: Request): Promise<RequestAdminVerification> {
    const token = this.extractBearerToken(req);
    if (!token) {
      return { authenticated: false, method: 'none' };
    }

    if (this.verifySessionToken(token)) {
      return { authenticated: true, method: 'passcode' };
    }

    if (token.split('.').length === 3) {
      const identity = await this.firebaseTokenVerifier(token);
      const expectedEmail = this.getAdminEmail();
      if (
        identity &&
        identity.emailVerified &&
        identity.email &&
        expectedEmail.length > 0 &&
        identity.email.trim().toLowerCase() === expectedEmail
      ) {
        return {
          authenticated: true,
          method: 'firebase_google',
          email: identity.email.trim().toLowerCase(),
        };
      }
    }

    return { authenticated: false, method: 'none' };
  }

  async isRequestAuthenticatedAsync(req: Request): Promise<boolean> {
    const result = await this.verifyRequestAdmin(req);
    return result.authenticated;
  }

  async verifyOptionalFirebaseUser(req: Request): Promise<VerifiedFirebaseIdentity | null> {
    const token = this.extractBearerToken(req);
    if (!token || token.split('.').length !== 3) {
      return null;
    }
    return this.firebaseTokenVerifier(token);
  }

  async verifyAuthenticatedUser(req: Request): Promise<AuthenticatedUserIdentity | null> {
    const firebaseUser = await this.verifyOptionalFirebaseUser(req);
    if (firebaseUser?.uid) {
      return {
        kind: 'firebase',
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        name: firebaseUser.name ?? null,
        emailVerified: firebaseUser.emailVerified,
      };
    }

    const adminCheck = await this.verifyRequestAdmin(req);
    if (adminCheck.authenticated) {
      return {
        kind: 'admin',
        uid: 'admin_session',
        email: adminCheck.email ?? this.getAdminEmail(),
        name: 'Admin',
        emailVerified: true,
      };
    }

    return null;
  }

  async bootstrapAdmin(passcode: string): Promise<{
    ok: boolean;
    status: number;
    error?: string;
    token?: string;
    expiresAt?: string;
  }> {
    const clean = passcode.trim();
    if (clean.length < MIN_PASSCODE_LENGTH) {
      return {
        ok: false,
        status: 400,
        error: `Admin password must be at least ${MIN_PASSCODE_LENGTH} characters.`,
      };
    }
    if (clean.length > 128) {
      return {
        ok: false,
        status: 400,
        error: 'Admin password must be 128 characters or fewer.',
      };
    }

    if (this.getEnvPasscode().length > 0) {
      return {
        ok: false,
        status: 409,
        error: 'Admin passcode is configured via server environment secrets. Sign in instead.',
      };
    }

    const encodedHash = await hashPasscode(clean);
    const inserted = await this.repo.insertConfigIfAbsent(
      ADMIN_CREDENTIAL_CONFIG_KEY,
      encodedHash,
    );
    if (!inserted) {
      return {
        ok: false,
        status: 409,
        error: 'Admin access has already been claimed. Sign in with your admin password.',
      };
    }

    const session = this.issueSessionToken();
    return {
      ok: true,
      status: 201,
      token: session.token,
      expiresAt: session.expiresAt,
    };
  }

  async login(passcode: string): Promise<{
    ok: boolean;
    status: number;
    error?: string;
    token?: string;
    expiresAt?: string;
  }> {
    const clean = passcode.trim();
    if (!clean) {
      return { ok: false, status: 400, error: 'Enter the admin password.' };
    }

    const envPasscode = this.getEnvPasscode();
    if (envPasscode.length > 0) {
      if (!timingSafeStringEqual(clean, envPasscode)) {
        return { ok: false, status: 401, error: 'Invalid admin password.' };
      }
      const session = this.issueSessionToken();
      return { ok: true, status: 200, token: session.token, expiresAt: session.expiresAt };
    }

    const storedHash = await this.repo.getConfigValue(ADMIN_CREDENTIAL_CONFIG_KEY);
    if (!storedHash) {
      return {
        ok: false,
        status: 409,
        error: 'No admin password has been set up yet. Claim admin access first.',
      };
    }

    const valid = await verifyPasscodeHash(clean, storedHash);
    if (!valid) {
      return { ok: false, status: 401, error: 'Invalid admin password.' };
    }

    const session = this.issueSessionToken();
    return { ok: true, status: 200, token: session.token, expiresAt: session.expiresAt };
  }

  requireAdminMiddleware = (req: Request, res: Response, next: NextFunction): void => {
    void this.verifyRequestAdmin(req)
      .then((verification) => {
        if (!verification.authenticated) {
          res.status(401).json({
            error: 'Admin access is required to fetch or refresh upstream market data.',
            requiresAdmin: true,
          });
          return;
        }
        next();
      })
      .catch(() => {
        res.status(401).json({
          error: 'Unable to verify admin credentials.',
          requiresAdmin: true,
        });
      });
  };
}
