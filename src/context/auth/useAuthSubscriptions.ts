import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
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
  hydratePeerListFromFirestore,
  isFirebaseConfigured,
  OperationType,
} from '../../lib/firebase.ts';
import type { SavedPeerList } from '../../types/financial.ts';
import { sortSavedPeerLists } from '../../utils/localWorkspaceDb.ts';
import { useResearchSubscriptions } from './useResearchSubscriptions.ts';

export function useAuthSubscriptions() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isAdminDocPresent, setIsAdminDocPresent] = useState<boolean>(false);

  const [myPeerLists, setMyPeerLists] = useState<SavedPeerList[]>([]);
  const [publicPeerLists, setPublicPeerLists] = useState<SavedPeerList[]>([]);
  const [cloudListsLoaded, setCloudListsLoaded] = useState<boolean>(false);
  const [publicGalleryLoaded, setPublicGalleryLoaded] = useState<boolean>(false);
  const research = useResearchSubscriptions(authReady, user);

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

  return {
    user,
    authReady,
    isAdminDocPresent,
    myPeerLists,
    publicPeerLists,
    cloudListsLoaded,
    publicGalleryLoaded,
    ...research,
  };
}
