import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  buildFirestoreChartSettingsPayload,
  buildFirestoreErrorInfo,
  buildFirestorePeerListCreatePayload,
  buildFirestorePeerListUpdatePayload,
  buildFirestoreUserProfilePayload,
  buildFirestoreUserResearchPayload,
  buildFirestoreUserStockThesisPayload,
  db,
  googleProvider,
  handleFirestoreError,
  hydrateChartSettingsFromFirestore,
  hydratePeerListFromFirestore,
  hydrateUserResearchStateFromFirestore,
  hydrateUserStockThesisFromFirestore,
  isFirebaseConfigured,
  OperationType,
  sanitizeDisplayName,
  sanitizeTickerDocId,
  type SyncedStockThesisInput,
  type SyncedUserResearchState,
} from '../lib/firebase.ts';
import type {
  PeerListVisibility,
  SavedPeerList,
  UserChartSettings,
} from '../types/financial.ts';
import { sortSavedPeerLists } from '../utils/localWorkspaceDb.ts';

export interface CreateCloudPeerListInput {
  id?: string;
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  visibility?: PeerListVisibility;
  pinned?: boolean;
}

export type ResearchSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export type HydratedCloudThesis = SyncedStockThesisInput & { updatedAt: string };

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  isFirebaseAdmin: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  getFreshIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  myPeerLists: SavedPeerList[];
  publicPeerLists: SavedPeerList[];
  cloudListsLoaded: boolean;
  publicGalleryLoaded: boolean;
  cloudChartSettings: UserChartSettings | null;
  cloudResearchState: SyncedUserResearchState | null;
  cloudResearchLoaded: boolean;
  cloudThesisNotes: Record<string, HydratedCloudThesis>;
  cloudThesesLoaded: boolean;
  researchSyncStatus: ResearchSyncStatus;
  createPeerListInCloud: (input: CreateCloudPeerListInput) => Promise<SavedPeerList>;
  updatePeerListInCloud: (list: SavedPeerList) => Promise<void>;
  deletePeerListInCloud: (listId: string) => Promise<void>;
  clonePublicPeerList: (sourceList: SavedPeerList) => Promise<SavedPeerList>;
  saveUserChartSettingsInCloud: (settings: UserChartSettings) => Promise<void>;
  patchUserResearchStateInCloud: (patch: Partial<SyncedUserResearchState>) => Promise<void>;
  saveUserThesisInCloud: (note: SyncedStockThesisInput) => Promise<void>;
  deleteUserThesisInCloud: (ticker: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthPopupError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in window was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this page and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This host domain is not authorized for Google sign-in yet.';
  }
  return err instanceof Error ? err.message : 'Unable to sign in with Google right now.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [isAdminDocPresent, setIsAdminDocPresent] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [myPeerLists, setMyPeerLists] = useState<SavedPeerList[]>([]);
  const [publicPeerLists, setPublicPeerLists] = useState<SavedPeerList[]>([]);
  const [cloudListsLoaded, setCloudListsLoaded] = useState<boolean>(false);
  const [publicGalleryLoaded, setPublicGalleryLoaded] = useState<boolean>(false);
  const [cloudChartSettings, setCloudChartSettings] = useState<UserChartSettings | null>(null);
  const [cloudResearchState, setCloudResearchState] = useState<SyncedUserResearchState | null>(null);
  const [cloudResearchLoaded, setCloudResearchLoaded] = useState<boolean>(false);
  const [cloudThesisNotes, setCloudThesisNotes] = useState<Record<string, HydratedCloudThesis>>({});
  const [cloudThesesLoaded, setCloudThesesLoaded] = useState<boolean>(false);
  const [researchSyncStatus, setResearchSyncStatus] = useState<ResearchSyncStatus>('local');
  const latestResearchStateRef = useRef<SyncedUserResearchState>({
    customMetrics: [],
    savedLayouts: [],
    collapsedSections: {},
    showChartEvents: true,
    promptPrefs: {
      sectorOverride: 'auto',
      includeSimpleMath: true,
      includePast4Q: true,
      horizonYears: 2,
      customFocus: '',
    },
    scenarioOverrides: {},
  });

  const isBootstrappedOwner = Boolean(
    user?.emailVerified &&
      user.email &&
      user.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(),
  );
  const isFirebaseAdmin = isBootstrappedOwner || isAdminDocPresent;

  // Listen to Firebase Auth state & upsert private user profile on sign-in
  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      setAuthReady(true);
      setCloudListsLoaded(true);
      setPublicGalleryLoaded(true);
      return;
    }

    const activeDb = db;
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setIsAdminDocPresent(false);
        setMyPeerLists([]);
        setCloudListsLoaded(false);
        setCloudChartSettings(null);
        setCloudResearchState(null);
        setCloudResearchLoaded(false);
        setCloudThesisNotes({});
        setCloudThesesLoaded(false);
        setResearchSyncStatus('local');
        return;
      }

      // Sync private profile document in /users/{uid} (strictly owner-isolated)
      if (nextUser.emailVerified && nextUser.email) {
        const userRef = doc(activeDb, 'users', nextUser.uid);
        void (async () => {
          try {
            const payload = buildFirestoreUserProfilePayload({
              uid: nextUser.uid,
              displayName: nextUser.displayName,
              email: nextUser.email,
              photoURL: nextUser.photoURL,
            });
            const existingSnap = await getDoc(userRef);
            if (existingSnap.exists()) {
              await updateDoc(userRef, {
                displayName: payload.displayName,
                email: payload.email,
                ...(payload.photoURL ? { photoURL: payload.photoURL } : {}),
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(userRef, {
                ...payload,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch (err) {
            const info = buildFirestoreErrorInfo(
              err,
              OperationType.WRITE,
              `users/${nextUser.uid}`,
            );
            console.error('Firestore Profile Sync Error:', JSON.stringify(info));
          }
        })();

        // Check /admins/{uid} membership (in addition to bootstrapped owner email)
        const adminRef = doc(activeDb, 'admins', nextUser.uid);
        void getDoc(adminRef)
          .then((snap) => setIsAdminDocPresent(snap.exists()))
          .catch(() => setIsAdminDocPresent(false));
      } else {
        setIsAdminDocPresent(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Real-time Public Community Peer Lists Gallery (readable even when signed out)
  useEffect(() => {
    if (!authReady) return;
    if (!isFirebaseConfigured || !db) {
      setPublicGalleryLoaded(true);
      return;
    }
    const publicQuery = query(
      collection(db, 'peerLists'),
      where('visibility', '==', 'public'),
    );

    const unsubscribe = onSnapshot(
      publicQuery,
      (snapshot) => {
        const parsed: SavedPeerList[] = [];
        for (const docSnap of snapshot.docs) {
          const item = hydratePeerListFromFirestore(
            docSnap.id,
            docSnap.data() as Record<string, unknown>,
          );
          if (item) parsed.push(item);
        }
        parsed.sort((a, b) => {
          const cloneDiff = (b.cloneCount ?? 0) - (a.cloneCount ?? 0);
          if (cloneDiff !== 0) return cloneDiff;
          return (b.updatedAt || '').localeCompare(a.updatedAt || '');
        });
        setPublicPeerLists(parsed);
        setPublicGalleryLoaded(true);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, 'peerLists');
        console.error('Firestore Public Gallery Error:', JSON.stringify(info));
        setPublicGalleryLoaded(true);
      },
    );

    return () => unsubscribe();
  }, [authReady]);

  // Real-time "My Peer Lists" subscription (ONLY attached when authReady && user)
  useEffect(() => {
    if (!authReady || !user || !db) return;
    const myListsQuery = query(
      collection(db, 'peerLists'),
      where('ownerId', '==', user.uid),
    );

    const unsubscribe = onSnapshot(
      myListsQuery,
      (snapshot) => {
        const parsed: SavedPeerList[] = [];
        for (const docSnap of snapshot.docs) {
          const item = hydratePeerListFromFirestore(
            docSnap.id,
            docSnap.data() as Record<string, unknown>,
          );
          if (item) parsed.push(item);
        }
        setMyPeerLists(sortSavedPeerLists(parsed));
        setCloudListsLoaded(true);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(err, OperationType.LIST, 'peerLists');
        console.error('Firestore My Peer Lists Error:', JSON.stringify(info));
        setCloudListsLoaded(true);
      },
    );

    return () => unsubscribe();
  }, [authReady, user]);

  // Real-time Per-User Chart Settings subscription (ONLY attached when authReady && user)
  useEffect(() => {
    if (!authReady || !user || !db) return;
    const settingsRef = doc(db, 'userSettings', user.uid);

    const unsubscribe = onSnapshot(
      settingsRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          setCloudChartSettings(null);
          return;
        }
        const hydrated = hydrateChartSettingsFromFirestore(
          docSnap.data() as Record<string, unknown>,
        );
        setCloudChartSettings(hydrated);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(
          err,
          OperationType.GET,
          `userSettings/${user.uid}`,
        );
        console.error('Firestore Chart Settings Error:', JSON.stringify(info));
      },
    );

    return () => unsubscribe();
  }, [authReady, user]);

  // Real-time Per-User Research State subscription (/userResearch/{uid})
  useEffect(() => {
    if (!authReady || !user || !db) return;
    const researchRef = doc(db, 'userResearch', user.uid);

    const unsubscribe = onSnapshot(
      researchRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          setCloudResearchState(null);
          setCloudResearchLoaded(true);
          return;
        }
        const hydrated = hydrateUserResearchStateFromFirestore(
          docSnap.data() as Record<string, unknown>,
        );
        if (hydrated) {
          latestResearchStateRef.current = hydrated;
          setCloudResearchState(hydrated);
          setResearchSyncStatus('synced');
        }
        setCloudResearchLoaded(true);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(
          err,
          OperationType.GET,
          `userResearch/${user.uid}`,
        );
        console.error('Firestore Research State Error:', JSON.stringify(info));
        setCloudResearchLoaded(true);
        setResearchSyncStatus('error');
      },
    );

    return () => unsubscribe();
  }, [authReady, user]);

  // Real-time Per-User Stock Theses subscription (/userResearch/{uid}/theses)
  useEffect(() => {
    if (!authReady || !user || !db) return;
    const thesesQuery = query(
      collection(db, 'userResearch', user.uid, 'theses'),
      limit(200),
    );

    const unsubscribe = onSnapshot(
      thesesQuery,
      (snapshot) => {
        const nextMap: Record<string, HydratedCloudThesis> = {};
        for (const docSnap of snapshot.docs) {
          const item = hydrateUserStockThesisFromFirestore(
            docSnap.data() as Record<string, unknown>,
          );
          if (item) nextMap[item.ticker] = item;
        }
        setCloudThesisNotes(nextMap);
        setCloudThesesLoaded(true);
      },
      (err) => {
        const info = buildFirestoreErrorInfo(
          err,
          OperationType.LIST,
          `userResearch/${user.uid}/theses`,
        );
        console.error('Firestore Theses Error:', JSON.stringify(info));
        setCloudThesesLoaded(true);
        setResearchSyncStatus('error');
      },
    );

    return () => unsubscribe();
  }, [authReady, user]);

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
    async (input: CreateCloudPeerListInput): Promise<SavedPeerList> => {
      const current = auth?.currentUser;
      if (!current || !db) {
        throw new Error('Sign in with Google to save cloud peer lists.');
      }

      const ownerName = sanitizeDisplayName(
        current.displayName || current.email?.split('@')[0],
        'Investor',
      );
      const payload = buildFirestorePeerListCreatePayload({
        ...input,
        ownerId: current.uid,
        ownerName,
      });

      const docPath = `peerLists/${payload.id}`;
      try {
        await setDoc(doc(db, 'peerLists', payload.id), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }

      const nowIso = new Date().toISOString();
      return {
        id: payload.id,
        name: payload.name,
        tickers: payload.tickers,
        ...(payload.sectorTag ? { sectorTag: payload.sectorTag } : {}),
        ...(payload.notes ? { notes: payload.notes } : {}),
        ...(payload.sourceIndustryPath ? { sourceIndustryPath: payload.sourceIndustryPath } : {}),
        ...(payload.sourceIndustryName ? { sourceIndustryName: payload.sourceIndustryName } : {}),
        visibility: payload.visibility,
        ownerId: payload.ownerId,
        ownerName: payload.ownerName,
        ownerLabel: payload.ownerName,
        cloneCount: 0,
        source: 'firestore',
        pinned: payload.pinned,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    },
    [],
  );

  const updatePeerListInCloud = useCallback(async (list: SavedPeerList): Promise<void> => {
    const current = auth?.currentUser;
    if (!current || !db) {
      throw new Error('Sign in with Google to update cloud peer lists.');
    }

    const ownerName = sanitizeDisplayName(
      list.ownerName || current.displayName || current.email?.split('@')[0],
      'Investor',
    );
    const updatePayload = buildFirestorePeerListUpdatePayload({
      name: list.name,
      tickers: list.tickers,
      sectorTag: list.sectorTag,
      notes: list.notes,
      sourceIndustryPath: list.sourceIndustryPath,
      sourceIndustryName: list.sourceIndustryName,
      visibility: list.visibility ?? 'public',
      pinned: list.pinned,
      ownerName,
    });

    const docPath = `peerLists/${list.id}`;
    try {
      await updateDoc(doc(db, 'peerLists', list.id), {
        ...updatePayload,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, docPath);
    }
  }, []);

  const deletePeerListInCloud = useCallback(async (listId: string): Promise<void> => {
    const current = auth?.currentUser;
    if (!current || !db) {
      throw new Error('Sign in with Google to delete cloud peer lists.');
    }
    const docPath = `peerLists/${listId}`;
    try {
      await deleteDoc(doc(db, 'peerLists', listId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    }
  }, []);

  const clonePublicPeerList = useCallback(
    async (sourceList: SavedPeerList): Promise<SavedPeerList> => {
      const current = auth?.currentUser;
      if (!current || !db) {
        throw new Error('Sign in with Google to clone public peer lists into My Lists.');
      }

      const baseName = sourceList.name.trim();
      const clonedName =
        baseName.length <= 70 ? `${baseName} (Cloned)` : `${baseName.slice(0, 70).trim()} (Copy)`;

      const cloned = await createPeerListInCloud({
        name: clonedName,
        tickers: sourceList.tickers,
        sectorTag: sourceList.sectorTag,
        notes: sourceList.notes,
        sourceIndustryPath: sourceList.sourceIndustryPath,
        sourceIndustryName: sourceList.sourceIndustryName,
        visibility: 'public',
        pinned: false,
      });

      // Atomically increment cloneCount on the source public Firestore list (Action 2 in firestore.rules)
      if (sourceList.source === 'firestore' && sourceList.visibility !== 'private') {
        try {
          await updateDoc(doc(db, 'peerLists', sourceList.id), {
            cloneCount: increment(1),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          const info = buildFirestoreErrorInfo(
            err,
            OperationType.UPDATE,
            `peerLists/${sourceList.id}`,
          );
          console.error('Firestore Clone Counter Warning:', JSON.stringify(info));
        }
      }

      return cloned;
    },
    [createPeerListInCloud],
  );

  const saveUserChartSettingsInCloud = useCallback(
    async (settings: UserChartSettings): Promise<void> => {
      const current = auth?.currentUser;
      if (!current || !db) return;

      const payload = buildFirestoreChartSettingsPayload(current.uid, settings);
      const docPath = `userSettings/${current.uid}`;
      try {
        await setDoc(doc(db, 'userSettings', current.uid), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        const info = buildFirestoreErrorInfo(err, OperationType.WRITE, docPath);
        console.error('Firestore Save Chart Settings Error:', JSON.stringify(info));
      }
    },
    [],
  );

  const patchUserResearchStateInCloud = useCallback(
    async (patch: Partial<SyncedUserResearchState>): Promise<void> => {
      const merged: SyncedUserResearchState = {
        ...latestResearchStateRef.current,
        ...patch,
      };
      latestResearchStateRef.current = merged;

      const current = auth?.currentUser;
      if (!current || !db || !current.emailVerified) return;

      const payload = buildFirestoreUserResearchPayload(current.uid, merged);
      const docPath = `userResearch/${current.uid}`;
      setResearchSyncStatus('syncing');
      try {
        await setDoc(doc(db, 'userResearch', current.uid), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        setResearchSyncStatus('synced');
      } catch (err) {
        setResearchSyncStatus('error');
        const info = buildFirestoreErrorInfo(err, OperationType.WRITE, docPath);
        console.error('Firestore Save Research State Error:', JSON.stringify(info));
      }
    },
    [],
  );

  const saveUserThesisInCloud = useCallback(
    async (note: SyncedStockThesisInput): Promise<void> => {
      const current = auth?.currentUser;
      if (!current || !db || !current.emailVerified) return;

      const payload = buildFirestoreUserStockThesisPayload(current.uid, note);
      const docPath = `userResearch/${current.uid}/theses/${payload.tickerId}`;
      setResearchSyncStatus('syncing');
      try {
        await setDoc(doc(db, 'userResearch', current.uid, 'theses', payload.tickerId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        setResearchSyncStatus('synced');
      } catch (err) {
        setResearchSyncStatus('error');
        const info = buildFirestoreErrorInfo(err, OperationType.WRITE, docPath);
        console.error('Firestore Save Thesis Error:', JSON.stringify(info));
      }
    },
    [],
  );

  const deleteUserThesisInCloud = useCallback(async (ticker: string): Promise<void> => {
    const current = auth?.currentUser;
    if (!current || !db || !current.emailVerified) return;

    const tickerId = sanitizeTickerDocId(ticker);
    const docPath = `userResearch/${current.uid}/theses/${tickerId}`;
    setResearchSyncStatus('syncing');
    try {
      await deleteDoc(doc(db, 'userResearch', current.uid, 'theses', tickerId));
      setResearchSyncStatus('synced');
    } catch (err) {
      setResearchSyncStatus('error');
      const info = buildFirestoreErrorInfo(err, OperationType.DELETE, docPath);
      console.error('Firestore Delete Thesis Error:', JSON.stringify(info));
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isSigningIn,
      isFirebaseAdmin,
      authError,
      clearAuthError: () => setAuthError(null),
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
