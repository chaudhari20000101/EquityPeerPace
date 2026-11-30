import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp, type App as FirebaseAdminApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { WorkspaceRepository } from './db/repository.ts';

const ADMIN_CREDENTIAL_CONFIG_KEY = 'admin_credential_scrypt_v1';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MIN_PASSCODE_LENGTH = 6;
const DEFAULT_ADMIN_EMAIL = 'chaudhari20000101@gmail.com';
const DEFAULT_FIREBASE_PROJECT_ID = 'herculian-ruler-8drm3';

export type AdminAuthMode = 'env_passcode' | 'claimed' | 'needs_bootstrap';

export interface AuthenticatedUserIdentity {
  kind: 'firebase' | 'admin';
  uid: string;
  email: string | null;
  name: string | null;
  emailVerified: boolean;
}

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name?: string | null;
}

export type FirebaseIdTokenVerifier = (
  idToken: string,
) => Promise<VerifiedFirebaseIdentity | null>;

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

let cachedFirebaseAdminApp: FirebaseAdminApp | null = null;
let firebaseConfigLoaded = false;
let cachedFirebaseProjectId: string | null = null;

function resolveFirebaseProjectId(): string | null {
  if (firebaseConfigLoaded) return cachedFirebaseProjectId;
  firebaseConfigLoaded = true;

  const envProjectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.GOOGLE_CLOUD_PROJECT ||
    ''
  ).trim();
  if (envProjectId) {
    cachedFirebaseProjectId = envProjectId;
    return cachedFirebaseProjectId;
  }

  try {
    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const configPath = path.resolve(__dirname, '../firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: unknown };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        cachedFirebaseProjectId = parsed.projectId.trim();
        return cachedFirebaseProjectId;
      }
    }
  } catch {
    // Non-fatal: fallback to default public Firebase project ID below
  }

  cachedFirebaseProjectId = DEFAULT_FIREBASE_PROJECT_ID;
  return cachedFirebaseProjectId;
}

function getOrInitFirebaseAdminApp(): FirebaseAdminApp | null {
  if (cachedFirebaseAdminApp) return cachedFirebaseAdminApp;
  const projectId = resolveFirebaseProjectId();
  if (!projectId) return null;

  try {
    cachedFirebaseAdminApp =
      getApps().length > 0 ? getApp() : initializeApp({ projectId });
    return cachedFirebaseAdminApp;
  } catch {
    return null;
  }
}

/**
 * Verifies a Firebase ID token using public Google JWKS certificates only (zero IAM required;
 * works on Starter Tier projects when checkRevoked is omitted).
 */
export function createDefaultFirebaseTokenVerifier(): FirebaseIdTokenVerifier {
  return async (idToken: string): Promise<VerifiedFirebaseIdentity | null> => {
    const app = getOrInitFirebaseAdminApp();
    if (!app) return null;
    try {
      const decoded = await getAuth(app).verifyIdToken(idToken);
      return {
        uid: decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email : null,
        emailVerified: decoded.email_verified === true,
        name: typeof decoded.name === 'string' ? decoded.name : null,
      };
    } catch {
      return null;
    }
  };
}

function scryptAsync(password: string, salt: Buffer, keyLen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLen, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare against dummy buffer of equal length to avoid early-return timing signal
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function hashPasscode(passcode: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await scryptAsync(passcode, salt, 64);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export async function verifyPasscodeHash(passcode: string, encoded: string): Promise<boolean> {
  const parts = encoded.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (salt.length < 8 || expected.length !== 64) return false;

  const derived = await scryptAsync(passcode, salt, 64);
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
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

    // Firebase ID tokens are 3-segment JWTs (header.payload.signature)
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

  /**
   * Verifies an optional Firebase Auth Bearer token for any signed-in user (admin or member)
   * without failing the request for guest visitors.
   */
  async verifyOptionalFirebaseUser(req: Request): Promise<VerifiedFirebaseIdentity | null> {
    const token = this.extractBearerToken(req);
    if (!token || token.split('.').length !== 3) {
      return null;
    }
    return this.firebaseTokenVerifier(token);
  }

  /**
   * Verifies that the caller is an authenticated user (any signed-in Firebase Auth user
   * or an unlocked Admin session). Returns null for unauthenticated guest visitors.
   */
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

  /**
   * One-time first-run admin setup when ADMIN_PASSCODE is unset and no admin credential exists yet.
   * Atomically locks itself once claimed.
   */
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
