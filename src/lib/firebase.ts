import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import {
  DEFAULT_FIREBASE_PUBLIC_CONFIG,
  resolveFirebaseClientConfig,
  type FirebaseAppletConfig,
} from './firebaseConfig.ts';

export {
  BOOTSTRAPPED_ADMIN_EMAIL,
  PEER_LIST_UPDATE_ALLOWED_KEYS,
  buildFirestoreChartSettingsPayload,
  buildFirestorePeerListCreatePayload,
  buildFirestorePeerListUpdatePayload,
  buildFirestoreUserProfilePayload,
  buildFirestoreUserResearchPayload,
  buildFirestoreUserStockThesisPayload,
  hydrateChartSettingsFromFirestore,
  hydratePeerListFromFirestore,
  hydrateUserResearchStateFromFirestore,
  hydrateUserStockThesisFromFirestore,
  isValidFirestoreId,
  sanitizeDisplayName,
  sanitizeFirestoreId,
  sanitizePeerListTickers,
  sanitizeTickerDocId,
  type SyncedPromptPrefs,
  type SyncedStockThesisInput,
  type SyncedUserResearchState,
} from './firebasePayloads.ts';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

const optionalConfigModules = import.meta.glob<{ default: Partial<FirebaseAppletConfig> }>(
  '../../firebase-applet-config.json',
  { eager: true },
);
const localFileConfig =
  optionalConfigModules['../../firebase-applet-config.json']?.default ?? null;

const resolvedFirebase = resolveFirebaseClientConfig(
  import.meta.env,
  localFileConfig,
  DEFAULT_FIREBASE_PUBLIC_CONFIG,
);

export const isFirebaseConfigured = resolvedFirebase.isConfigured;

export const firebaseApp: FirebaseApp | null = resolvedFirebase.config
  ? getApps().length > 0
    ? getApp()
    : initializeApp(resolvedFirebase.config)
  : null;

// CRITICAL: Pass firestoreDatabaseId when configured so the SDK connects to the provisioned named database
export const db: Firestore | null =
  firebaseApp && resolvedFirebase.config
    ? resolvedFirebase.config.firestoreDatabaseId
      ? getFirestore(firebaseApp, resolvedFirebase.config.firestoreDatabaseId)
      : getFirestore(firebaseApp)
    : null;

export const auth: Auth | null = firebaseApp ? getAuth(firebaseApp) : null;

export const googleProvider: GoogleAuthProvider | null = firebaseApp
  ? (() => {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      return provider;
    })()
  : null;

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const currentUser = auth?.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    // Other errors (such as permission-denied on default-deny test/connection) confirm online connectivity
  }
}

void testConnection();

