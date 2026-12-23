import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp, type App as FirebaseAdminApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const DEFAULT_ADMIN_EMAIL = 'chaudhari20000101@gmail.com';
const DEFAULT_FIREBASE_PROJECT_ID = 'herculian-ruler-8drm3';

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name?: string | null;
}

export type FirebaseIdTokenVerifier = (
  idToken: string,
) => Promise<VerifiedFirebaseIdentity | null>;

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
    const configPath = path.resolve(__dirname, '../../firebase-applet-config.json');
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

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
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
