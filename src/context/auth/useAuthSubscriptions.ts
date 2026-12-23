import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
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
  buildFirestoreErrorInfo,
  buildFirestoreUserProfilePayload,
  db,
  hydrateChartSettingsFromFirestore,
  hydratePeerListFromFirestore,
  hydrateUserResearchStateFromFirestore,
  hydrateUserStockThesisFromFirestore,
  isFirebaseConfigured,
  OperationType,
  type SyncedUserResearchState,
} from '../../lib/firebase.ts';
import type { SavedPeerList, UserChartSettings } from '../../types/financial.ts';
import { sortSavedPeerLists } from '../../utils/localWorkspaceDb.ts';
import {
  DEFAULT_RESEARCH_STATE,
  type HydratedCloudThesis,
  type ResearchSyncStatus,
} from './authTypes.ts';

export function useAuthSubscriptions() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isAdminDocPresent, setIsAdminDocPresent] = useState<boolean>(false);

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
  const latestResearchStateRef = useRef<SyncedUserResearchState>(DEFAULT_RESEARCH_STATE);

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

  return {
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
  };
}
