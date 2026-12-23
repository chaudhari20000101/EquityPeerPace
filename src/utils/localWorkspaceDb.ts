import type {
  CompanyPeerData,
  SavedPeerList,
} from '../types/financial.ts';
import {
  LEGACY_WORKSPACE_DB_NAME,
  META_RECORD_ID,
  META_STORE,
  PEERS_STORE,
  SAVED_LISTS_STORE,
  WORKSPACE_DB_NAME,
  WORKSPACE_DB_VERSION,
  WORKSPACE_SCHEMA_VERSION,
  isValidPeerData,
  normalizeSavedPeerList,
  openExistingLegacyWorkspaceDb,
  openWorkspaceDb,
  reqToPromise,
  runTransaction,
  sortSavedPeerLists,
  type StoredPeerRecord,
  type StoredWorkspaceMeta,
} from './localWorkspace/idbCore.ts';
import {
  createWorkspaceExportJson,
  formatFetchDateShort,
  formatLocalSaveTimestamp,
  parseWorkspaceImportJson,
} from './localWorkspace/workspaceSnapshotIo.ts';
import {
  clearLocalPeerCacheDb,
  loadMarketDirectoryFromLocalDb,
  loadMarketIndustryFromLocalDb,
  saveMarketDirectoryToLocalDb,
  saveMarketIndustryToLocalDb,
} from './localWorkspace/marketCacheDb.ts';

export {
  WORKSPACE_DB_NAME,
  LEGACY_WORKSPACE_DB_NAME,
  WORKSPACE_DB_VERSION,
  WORKSPACE_SCHEMA_VERSION,
  normalizeSavedPeerList,
  sortSavedPeerLists,
  isValidPeerData,
  createWorkspaceExportJson,
  parseWorkspaceImportJson,
  formatLocalSaveTimestamp,
  formatFetchDateShort,
  loadMarketDirectoryFromLocalDb,
  saveMarketDirectoryToLocalDb,
  loadMarketIndustryFromLocalDb,
  saveMarketIndustryToLocalDb,
  clearLocalPeerCacheDb,
  type StoredPeerRecord,
  type StoredWorkspaceMeta,
};

async function readWorkspaceFromOpenDb(db: IDBDatabase): Promise<{
  activeTickers: string[] | null;
  peersByTicker: Record<string, CompanyPeerData>;
  savedPeerLists: SavedPeerList[];
  lastSavedAt: string | null;
} | null> {
  if (
    !db.objectStoreNames.contains(PEERS_STORE) ||
    !db.objectStoreNames.contains(META_STORE)
  ) {
    return null;
  }

  const hasSavedListsStore = db.objectStoreNames.contains(SAVED_LISTS_STORE);
  const stores = hasSavedListsStore
    ? [PEERS_STORE, META_STORE, SAVED_LISTS_STORE]
    : [PEERS_STORE, META_STORE];

  const result = await runTransaction(db, stores, 'readonly', async (tx) => {
    const peerRecords = (await reqToPromise(
      tx.objectStore(PEERS_STORE).getAll(),
    )) as StoredPeerRecord[];
    const meta = (await reqToPromise(
      tx.objectStore(META_STORE).get(META_RECORD_ID),
    )) as StoredWorkspaceMeta | undefined;
    const rawLists = hasSavedListsStore
      ? ((await reqToPromise(tx.objectStore(SAVED_LISTS_STORE).getAll())) as unknown[])
      : [];
    return { peerRecords, meta, rawLists };
  });

  if (!result) return null;

  const peersByTicker: Record<string, CompanyPeerData> = {};
  let latestSavedAt: string | null = result.meta?.lastSavedAt ?? null;

  for (const rec of result.peerRecords) {
    if (rec?.ticker && rec.peer && isValidPeerData(rec.peer)) {
      const ticker = rec.ticker.toUpperCase().trim();
      peersByTicker[ticker] = rec.peer;
      const ts = rec.savedAt || rec.peer.fetchedAt;
      if (ts && (!latestSavedAt || ts > latestSavedAt)) {
        latestSavedAt = ts;
      }
    }
  }

  const savedPeerLists: SavedPeerList[] = [];
  for (const item of result.rawLists) {
    const normalized = normalizeSavedPeerList(item);
    if (normalized) {
      savedPeerLists.push(normalized);
      if (normalized.updatedAt && (!latestSavedAt || normalized.updatedAt > latestSavedAt)) {
        latestSavedAt = normalized.updatedAt;
      }
    }
  }

  const activeTickers =
    Array.isArray(result.meta?.activeTickers) &&
    result.meta.activeTickers.every((t) => typeof t === 'string')
      ? result.meta.activeTickers
      : null;

  return {
    activeTickers,
    peersByTicker,
    savedPeerLists: sortSavedPeerLists(savedPeerLists),
    lastSavedAt: latestSavedAt,
  };
}

/**
 * Loads all locally cached peers, saved peer lists, and workspace metadata from Browser IndexedDB.
 * Automatically migrates existing records from the legacy `peerpace-local-db` store if present.
 */
export async function loadLocalWorkspaceFromDb(): Promise<{
  activeTickers: string[] | null;
  peersByTicker: Record<string, CompanyPeerData>;
  savedPeerLists: SavedPeerList[];
  lastSavedAt: string | null;
  supported: boolean;
}> {
  const db = await openWorkspaceDb();
  if (!db) {
    return {
      activeTickers: null,
      peersByTicker: {},
      savedPeerLists: [],
      lastSavedAt: null,
      supported: false,
    };
  }

  try {
    const primary = await readWorkspaceFromOpenDb(db);
    if (
      primary &&
      (Object.keys(primary.peersByTicker).length > 0 ||
        primary.savedPeerLists.length > 0 ||
        (primary.activeTickers && primary.activeTickers.length > 0))
    ) {
      return {
        ...primary,
        supported: true,
      };
    }

    // Attempt seamless one-time migration from legacy peerpace-local-db
    const legacyDb = await openExistingLegacyWorkspaceDb();
    if (legacyDb) {
      try {
        const legacy = await readWorkspaceFromOpenDb(legacyDb);
        if (
          legacy &&
          (Object.keys(legacy.peersByTicker).length > 0 ||
            (legacy.activeTickers && legacy.activeTickers.length > 0))
        ) {
          const migratedPeers = Object.values(legacy.peersByTicker);
          if (migratedPeers.length > 0) {
            await savePeersToLocalDb(migratedPeers);
          }
          if (legacy.activeTickers && legacy.activeTickers.length > 0) {
            await saveActiveTickersToLocalDb(legacy.activeTickers);
          }
          return {
            ...legacy,
            supported: true,
          };
        }
      } finally {
        legacyDb.close();
      }
    }

    return {
      activeTickers: primary?.activeTickers ?? null,
      peersByTicker: primary?.peersByTicker ?? {},
      savedPeerLists: primary?.savedPeerLists ?? [],
      lastSavedAt: primary?.lastSavedAt ?? null,
      supported: true,
    };
  } finally {
    db.close();
  }
}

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
