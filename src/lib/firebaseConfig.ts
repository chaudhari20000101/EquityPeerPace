export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  oAuthClientId?: string;
}

export interface FirebaseClientEnv {
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_DATABASE_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  [key: string]: unknown;
}

export interface ResolvedFirebaseClientConfig {
  config: FirebaseAppletConfig | null;
  isConfigured: boolean;
}

/**
 * Non-secret public Firebase project identifiers (contains NO API keys or secrets).
 * Allows deployments where firebase-applet-config.json is excluded from Git to run
 * with only VITE_FIREBASE_API_KEY configured in environment variables / secrets.
 */
export const DEFAULT_FIREBASE_PUBLIC_CONFIG: Omit<FirebaseAppletConfig, 'apiKey'> = {
  projectId: 'herculian-ruler-8drm3',
  appId: '1:375427302342:web:81d2b26307054d24f3e8c7',
  authDomain: 'herculian-ruler-8drm3.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-equitypeerpace-c1c7619d-a94c-4a97-90aa-03ee16b44373',
  storageBucket: 'herculian-ruler-8drm3.firebasestorage.app',
  messagingSenderId: '375427302342',
  oAuthClientId: '375427302342-i2q5i675cmsotg4qimim84m4lup5kmgd.apps.googleusercontent.com',
};

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function pickFirstNonEmpty(...values: unknown[]): string {
  for (const val of values) {
    const cleaned = cleanString(val);
    if (cleaned) return cleaned;
  }
  return '';
}

/**
 * Resolves the Firebase Web SDK configuration from optional `VITE_FIREBASE_*`
 * environment overrides, an optional local `firebase-applet-config.json`, and
 * optional non-secret project defaults.
 * Returns `{ config: null, isConfigured: false }` when apiKey/projectId/appId are absent
 * so external clones without local credentials still compile and run cleanly in guest mode.
 */
export function resolveFirebaseClientConfig(
  env: FirebaseClientEnv = {},
  fileConfig?: Partial<FirebaseAppletConfig> | null,
  defaults?: Partial<Omit<FirebaseAppletConfig, 'apiKey'>> | null,
): ResolvedFirebaseClientConfig {
  const projectId = pickFirstNonEmpty(
    env.VITE_FIREBASE_PROJECT_ID,
    fileConfig?.projectId,
    defaults?.projectId,
  );
  const appId = pickFirstNonEmpty(
    env.VITE_FIREBASE_APP_ID,
    fileConfig?.appId,
    defaults?.appId,
  );
  const apiKey = pickFirstNonEmpty(env.VITE_FIREBASE_API_KEY, fileConfig?.apiKey);

  if (!projectId || !appId || !apiKey) {
    return { config: null, isConfigured: false };
  }

  const authDomain = pickFirstNonEmpty(
    env.VITE_FIREBASE_AUTH_DOMAIN,
    fileConfig?.authDomain,
    defaults?.authDomain,
  );
  const firestoreDatabaseId = pickFirstNonEmpty(
    env.VITE_FIREBASE_DATABASE_ID,
    fileConfig?.firestoreDatabaseId,
    defaults?.firestoreDatabaseId,
  );
  const storageBucket = pickFirstNonEmpty(
    env.VITE_FIREBASE_STORAGE_BUCKET,
    fileConfig?.storageBucket,
    defaults?.storageBucket,
  );
  const messagingSenderId = pickFirstNonEmpty(
    env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    fileConfig?.messagingSenderId,
    defaults?.messagingSenderId,
  );
  const oAuthClientId = pickFirstNonEmpty(
    fileConfig?.oAuthClientId,
    defaults?.oAuthClientId,
  );

  return {
    isConfigured: true,
    config: {
      projectId,
      appId,
      apiKey,
      ...(authDomain ? { authDomain } : {}),
      ...(firestoreDatabaseId ? { firestoreDatabaseId } : {}),
      ...(storageBucket ? { storageBucket } : {}),
      ...(messagingSenderId ? { messagingSenderId } : {}),
      ...(oAuthClientId ? { oAuthClientId } : {}),
    },
  };
}
