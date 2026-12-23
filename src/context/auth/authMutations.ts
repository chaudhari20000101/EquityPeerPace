import {
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  buildFirestoreChartSettingsPayload,
  buildFirestoreErrorInfo,
  buildFirestorePeerListCreatePayload,
  buildFirestorePeerListUpdatePayload,
  buildFirestoreUserResearchPayload,
  buildFirestoreUserStockThesisPayload,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeDisplayName,
  sanitizeTickerDocId,
  type SyncedStockThesisInput,
  type SyncedUserResearchState,
} from '../../lib/firebase.ts';
import type { SavedPeerList, UserChartSettings } from '../../types/financial.ts';
import type { CreateCloudPeerListInput, ResearchSyncStatus } from './authTypes.ts';

export async function createCloudPeerListDoc(
  input: CreateCloudPeerListInput,
): Promise<SavedPeerList> {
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
}

export async function updateCloudPeerListDoc(list: SavedPeerList): Promise<void> {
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
}

export async function deleteCloudPeerListDoc(listId: string): Promise<void> {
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
}

export async function cloneCloudPublicPeerList(
  sourceList: SavedPeerList,
  createFn: (input: CreateCloudPeerListInput) => Promise<SavedPeerList>,
): Promise<SavedPeerList> {
  const current = auth?.currentUser;
  if (!current || !db) {
    throw new Error('Sign in with Google to clone public peer lists into My Lists.');
  }

  const baseName = sourceList.name.trim();
  const clonedName =
    baseName.length <= 70 ? `${baseName} (Cloned)` : `${baseName.slice(0, 70).trim()} (Copy)`;

  const cloned = await createFn({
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
}

export async function saveCloudChartSettingsDoc(settings: UserChartSettings): Promise<void> {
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
}

export async function patchCloudResearchStateDoc(
  merged: SyncedUserResearchState,
  setStatus: (status: ResearchSyncStatus) => void,
): Promise<void> {
  const current = auth?.currentUser;
  if (!current || !db || !current.emailVerified) return;

  const payload = buildFirestoreUserResearchPayload(current.uid, merged);
  const docPath = `userResearch/${current.uid}`;
  setStatus('syncing');
  try {
    await setDoc(doc(db, 'userResearch', current.uid), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    setStatus('synced');
  } catch (err) {
    setStatus('error');
    const info = buildFirestoreErrorInfo(err, OperationType.WRITE, docPath);
    console.error('Firestore Save Research State Error:', JSON.stringify(info));
  }
}

export async function saveCloudThesisDoc(
  note: SyncedStockThesisInput,
  setStatus: (status: ResearchSyncStatus) => void,
): Promise<void> {
  const current = auth?.currentUser;
  if (!current || !db || !current.emailVerified) return;

  const payload = buildFirestoreUserStockThesisPayload(current.uid, note);
  const docPath = `userResearch/${current.uid}/theses/${payload.tickerId}`;
  setStatus('syncing');
  try {
    await setDoc(doc(db, 'userResearch', current.uid, 'theses', payload.tickerId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    setStatus('synced');
  } catch (err) {
    setStatus('error');
    const info = buildFirestoreErrorInfo(err, OperationType.WRITE, docPath);
    console.error('Firestore Save Thesis Error:', JSON.stringify(info));
  }
}

export async function deleteCloudThesisDoc(
  ticker: string,
  setStatus: (status: ResearchSyncStatus) => void,
): Promise<void> {
  const current = auth?.currentUser;
  if (!current || !db || !current.emailVerified) return;

  const tickerId = sanitizeTickerDocId(ticker);
  const docPath = `userResearch/${current.uid}/theses/${tickerId}`;
  setStatus('syncing');
  try {
    await deleteDoc(doc(db, 'userResearch', current.uid, 'theses', tickerId));
    setStatus('synced');
  } catch (err) {
    setStatus('error');
    const info = buildFirestoreErrorInfo(err, OperationType.DELETE, docPath);
    console.error('Firestore Delete Thesis Error:', JSON.stringify(info));
  }
}
