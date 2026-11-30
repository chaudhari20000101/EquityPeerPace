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
 * environment overrides and an optional local `firebase-applet-config.json`.
 * Returns `{ config: null, isConfigured: false }` when required fields are absent
 * so external clones without local credentials still compile and run cleanly in guest mode.
 */
export function resolveFirebaseClientConfig(
  env: FirebaseClientEnv = {},
  fileConfig?: Partial<FirebaseAppletConfig> | null,
): ResolvedFirebaseClientConfig {
  const projectId = pickFirstNonEmpty(env.VITE_FIREBASE_PROJECT_ID, fileConfig?.projectId);
  const appId = pickFirstNonEmpty(env.VITE_FIREBASE_APP_ID, fileConfig?.appId);
  const apiKey = pickFirstNonEmpty(env.VITE_FIREBASE_API_KEY, fileConfig?.apiKey);

  if (!projectId || !appId || !apiKey) {
    return { config: null, isConfigured: false };
  }

  const authDomain = pickFirstNonEmpty(env.VITE_FIREBASE_AUTH_DOMAIN, fileConfig?.authDomain);
  const firestoreDatabaseId = pickFirstNonEmpty(
    env.VITE_FIREBASE_DATABASE_ID,
    fileConfig?.firestoreDatabaseId,
  );
  const storageBucket = pickFirstNonEmpty(
    env.VITE_FIREBASE_STORAGE_BUCKET,
    fileConfig?.storageBucket,
  );
  const messagingSenderId = pickFirstNonEmpty(
    env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    fileConfig?.messagingSenderId,
  );
  const oAuthClientId = cleanString(fileConfig?.oAuthClientId);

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
