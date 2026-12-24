import type { CompanyPeerData, SavedPeerList } from '../../types/financial.ts';
import {
  META_RECORD_ID,
  META_STORE,
  PEERS_STORE,
  SAVED_LISTS_STORE,
  WORKSPACE_SCHEMA_VERSION,
  openWorkspaceDb,
  runTransaction,
  type StoredPeerRecord,
  type StoredWorkspaceMeta,
} from './idbCore.ts';

/**
 * Saves or overwrites one or more fetched stock datasets in Browser IndexedDB.
 */
export async function savePeersToLocalDb(peersList: CompanyPeerData[]): Promise<string | null> {
  if (peersList.length === 0) return null;
  const db = await openWorkspaceDb();
  if (!db) return null;

  const savedAt = new Date().toISOString();
  try {
    await runTransaction(db, [PEERS_STORE], 'readwrite', async (tx) => {
      const store = tx.objectStore(PEERS_STORE);
      for (const peer of peersList) {
        const record: StoredPeerRecord = {
          ticker: peer.ticker.toUpperCase().trim(),
          peer,
          savedAt,
        };
        store.put(record);
      }
      return true;
    });
    return savedAt;
  } finally {
    db.close();
  }
}

/**
 * Persists the current active basket order and timestamp in Browser IndexedDB.
 */
export async function saveActiveTickersToLocalDb(activeTickers: string[]): Promise<string | null> {
  const db = await openWorkspaceDb();
  if (!db) return null;

  const lastSavedAt = new Date().toISOString();
  try {
    await runTransaction(db, [META_STORE], 'readwrite', async (tx) => {
      const meta: StoredWorkspaceMeta = {
        id: META_RECORD_ID,
        activeTickers,
        lastSavedAt,
        schemaVersion: WORKSPACE_SCHEMA_VERSION,
      };
      tx.objectStore(META_STORE).put(meta);
      return true;
    });
    return lastSavedAt;
  } finally {
    db.close();
  }
}

/**
 * Creates or updates a single SavedPeerList in Browser IndexedDB.
 */
export async function savePeerListToLocalDb(list: SavedPeerList): Promise<string | null> {
  const db = await openWorkspaceDb();
  if (!db) return null;

  const savedAt = new Date().toISOString();
  try {
    await runTransaction(db, [SAVED_LISTS_STORE], 'readwrite', async (tx) => {
      tx.objectStore(SAVED_LISTS_STORE).put(list);
      return true;
    });
    return savedAt;
  } finally {
    db.close();
  }
}

/**
 * Upserts multiple SavedPeerList records in Browser IndexedDB (used on workspace JSON import).
 */
export async function saveAllPeerListsToLocalDb(lists: SavedPeerList[]): Promise<string | null> {
  if (lists.length === 0) return null;
  const db = await openWorkspaceDb();
  if (!db) return null;

  const savedAt = new Date().toISOString();
  try {
    await runTransaction(db, [SAVED_LISTS_STORE], 'readwrite', async (tx) => {
      const store = tx.objectStore(SAVED_LISTS_STORE);
      for (const list of lists) {
        store.put(list);
      }
      return true;
    });
    return savedAt;
  } finally {
    db.close();
  }
}

/**
 * Deletes a SavedPeerList by ID from Browser IndexedDB.
 */
export async function deletePeerListFromLocalDb(id: string): Promise<boolean> {
  const db = await openWorkspaceDb();
  if (!db) return false;
  try {
    const res = await runTransaction(db, [SAVED_LISTS_STORE], 'readwrite', async (tx) => {
      tx.objectStore(SAVED_LISTS_STORE).delete(id);
      return true;
    });
    return res === true;
  } finally {
    db.close();
  }
}
