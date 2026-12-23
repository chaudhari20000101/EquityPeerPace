import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  googleProvider,
  type SyncedStockThesisInput,
  type SyncedUserResearchState,
} from '../lib/firebase.ts';
import type { SavedPeerList, UserChartSettings } from '../types/financial.ts';
import {
  cloneCloudPublicPeerList,
  createCloudPeerListDoc,
  deleteCloudPeerListDoc,
  deleteCloudThesisDoc,
  patchCloudResearchStateDoc,
  saveCloudChartSettingsDoc,
  saveCloudThesisDoc,
  updateCloudPeerListDoc,
} from './auth/authMutations.ts';
import {
  formatAuthPopupError,
  type AuthContextValue,
  type CreateCloudPeerListInput,
  type HydratedCloudThesis,
  type ResearchSyncStatus,
} from './auth/authTypes.ts';
import { useAuthSubscriptions } from './auth/useAuthSubscriptions.ts';

export type { CreateCloudPeerListInput, HydratedCloudThesis, ResearchSyncStatus };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const {
    user,
    authReady,
    isAdminDocPresent,
    myPeerLists,
    publicPeerLists,
    cloudListsLoaded,
    publicGalleryLoaded,
    cloudChartSettings,
    cloudResearchState,
    cloudResearchLoaded,
    cloudThesisNotes,
    cloudThesesLoaded,
    researchSyncStatus,
    setResearchSyncStatus,
    latestResearchStateRef,
  } = useAuthSubscriptions();

  const isBootstrappedOwner = Boolean(
    user?.emailVerified &&
      user.email &&
      user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(),
  );
  const isFirebaseAdmin = isBootstrappedOwner || isAdminDocPresent;

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setAuthError(null);
    if (!auth || !googleProvider) {
      setAuthError(
        'Firebase sign-in is not configured in this environment. Add firebase-applet-config.json or VITE_FIREBASE_* variables.',
      );
      return null;
    }
    setIsSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      setAuthError(formatAuthPopupError(err));
      return null;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async (): Promise<void> => {
    setAuthError(null);
    if (!auth) return;
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign out right now.');
    }
  }, []);

  const getFreshIdToken = useCallback(
    async (forceRefresh = false): Promise<string | null> => {
      const current = auth?.currentUser;
      if (!current) return null;
      try {
        return await current.getIdToken(forceRefresh);
      } catch {
        return null;
      }
    },
    [],
  );

  const createPeerListInCloud = useCallback(
    (input: CreateCloudPeerListInput): Promise<SavedPeerList> =>
      createCloudPeerListDoc(input),
    [],
  );

  const updatePeerListInCloud = useCallback(
    (list: SavedPeerList): Promise<void> => updateCloudPeerListDoc(list),
    [],
  );

  const deletePeerListInCloud = useCallback(
    (listId: string): Promise<void> => deleteCloudPeerListDoc(listId),
    [],
  );

  const clonePublicPeerList = useCallback(
    (sourceList: SavedPeerList): Promise<SavedPeerList> =>
      cloneCloudPublicPeerList(sourceList, createPeerListInCloud),
    [createPeerListInCloud],
  );

  const saveUserChartSettingsInCloud = useCallback(
    (settings: UserChartSettings): Promise<void> => saveCloudChartSettingsDoc(settings),
    [],
  );

  const patchUserResearchStateInCloud = useCallback(
    (patch: Partial<SyncedUserResearchState>): Promise<void> => {
      const merged: SyncedUserResearchState = {
        ...latestResearchStateRef.current,
        ...patch,
      };
      latestResearchStateRef.current = merged;
      return patchCloudResearchStateDoc(merged, setResearchSyncStatus);
    },
    [latestResearchStateRef, setResearchSyncStatus],
  );

  const saveUserThesisInCloud = useCallback(
    (note: SyncedStockThesisInput): Promise<void> =>
      saveCloudThesisDoc(note, setResearchSyncStatus),
    [setResearchSyncStatus],
  );

  const deleteUserThesisInCloud = useCallback(
    (ticker: string): Promise<void> => deleteCloudThesisDoc(ticker, setResearchSyncStatus),
    [setResearchSyncStatus],
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isSigningIn,
      isFirebaseAdmin,
      authError,
      clearAuthError,
      signInWithGoogle,
      signOutUser,
      getFreshIdToken,
      myPeerLists,
      publicPeerLists,
      cloudListsLoaded,
      publicGalleryLoaded,
      cloudChartSettings,
      cloudResearchState,
      cloudResearchLoaded,
      cloudThesisNotes,
      cloudThesesLoaded,
      researchSyncStatus,
      createPeerListInCloud,
      updatePeerListInCloud,
      deletePeerListInCloud,
      clonePublicPeerList,
      saveUserChartSettingsInCloud,
      patchUserResearchStateInCloud,
      saveUserThesisInCloud,
      deleteUserThesisInCloud,
    }),
    [
      user,
      authReady,
      isSigningIn,
      isFirebaseAdmin,
      authError,
      clearAuthError,
      signInWithGoogle,
      signOutUser,
      getFreshIdToken,
      myPeerLists,
      publicPeerLists,
      cloudListsLoaded,
      publicGalleryLoaded,
      cloudChartSettings,
      cloudResearchState,
      cloudResearchLoaded,
      cloudThesisNotes,
      cloudThesesLoaded,
      researchSyncStatus,
      createPeerListInCloud,
      updatePeerListInCloud,
      deletePeerListInCloud,
      clonePublicPeerList,
      saveUserChartSettingsInCloud,
      patchUserResearchStateInCloud,
      saveUserThesisInCloud,
      deleteUserThesisInCloud,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
