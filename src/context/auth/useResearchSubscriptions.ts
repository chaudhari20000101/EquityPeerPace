import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
} from 'firebase/firestore';
import {
  buildFirestoreErrorInfo,
  db,
  hydrateChartSettingsFromFirestore,
  hydrateUserResearchStateFromFirestore,
  hydrateUserStockThesisFromFirestore,
  isFirebaseConfigured,
  OperationType,
  type SyncedUserResearchState,
} from '../../lib/firebase.ts';
import type { UserChartSettings } from '../../types/financial.ts';
import {
  DEFAULT_RESEARCH_STATE,
  type HydratedCloudThesis,
  type ResearchSyncStatus,
} from './authTypes.ts';

export function useResearchSubscriptions(authReady: boolean, user: User | null) {
  const [cloudChartSettings, setCloudChartSettings] = useState<UserChartSettings | null>(null);
  const [cloudResearchState, setCloudResearchState] = useState<SyncedUserResearchState | null>(null);
  const [cloudResearchLoaded, setCloudResearchLoaded] = useState<boolean>(false);
  const [cloudThesisNotes, setCloudThesisNotes] = useState<Record<string, HydratedCloudThesis>>({});
  const [cloudThesesLoaded, setCloudThesesLoaded] = useState<boolean>(false);
  const [researchSyncStatus, setResearchSyncStatus] = useState<ResearchSyncStatus>('local');
  const latestResearchStateRef = useRef<SyncedUserResearchState>(DEFAULT_RESEARCH_STATE);

  useEffect(() => {
    if (!user) {
      setCloudChartSettings(null);
      setCloudResearchState(null);
      setCloudResearchLoaded(false);
      setCloudThesisNotes({});
      setCloudThesesLoaded(false);
      setResearchSyncStatus('local');
    }
  }, [user]);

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

  useEffect(() => {
    if (!authReady || !user || !db) return;
    if (!isFirebaseConfigured) return;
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
