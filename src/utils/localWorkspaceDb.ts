import type {
  CompanyPeerData,
  EquityPeerPaceWorkspaceSnapshot,
  ManagementGuidance,
} from '../types/financial.ts';
import { parseImportedGuidancePayload } from './guidance.ts';

export const WORKSPACE_DB_NAME = 'equitypeerpace-local-db';
export const LEGACY_WORKSPACE_DB_NAME = 'peerpace-local-db';
export const WORKSPACE_DB_VERSION = 1;
export const WORKSPACE_SCHEMA_VERSION = 1;

const PEERS_STORE = 'peers';
const META_STORE = 'workspaceMeta';
const META_RECORD_ID = 'active-workspace';

export interface StoredPeerRecord {
  ticker: string;
  peer: CompanyPeerData;
  savedAt: string;
}

export interface StoredWorkspaceMeta {
  id: string;
  activeTickers: string[];
  lastSavedAt: string;
  schemaVersion: number;
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openWorkspaceDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(WORKSPACE_DB_NAME, WORKSPACE_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PEERS_STORE)) {
          db.createObjectStore(PEERS_STORE, { keyPath: 'ticker' });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function runTransaction<T>(
  db: IDBDatabase,
  storeNames: string[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => Promise<T>,
): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeNames, mode);
      let settled = false;

      const finish = (val: T | null) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };

      tx.onerror = () => finish(null);
      tx.onabort = () => finish(null);

      work(tx)
        .then((result) => {
          if (mode === 'readonly') {
            finish(result);
          } else {
            tx.oncomplete = () => finish(result);
          }
        })
        .catch(() => finish(null));
    } catch {
      resolve(null);
    }
  });
}

function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openExistingLegacyWorkspaceDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(LEGACY_WORKSPACE_DB_NAME);
      let createdFresh = false;

      request.onupgradeneeded = (event) => {
        if ((event as IDBVersionChangeEvent).oldVersion === 0) {
          // Legacy database did not exist; abort so we do not create an empty database
          createdFresh = true;
          request.transaction?.abort();
        }
      };

      request.onsuccess = () => {
        if (createdFresh) {
          request.result.close();
          resolve(null);
          return;
        }
        resolve(request.result);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readWorkspaceFromOpenDb(db: IDBDatabase): Promise<{
  activeTickers: string[] | null;
  peersByTicker: Record<string, CompanyPeerData>;
  lastSavedAt: string | null;
} | null> {
  if (
    !db.objectStoreNames.contains(PEERS_STORE) ||
    !db.objectStoreNames.contains(META_STORE)
  ) {
    return null;
  }

  const result = await runTransaction(
    db,
    [PEERS_STORE, META_STORE],
    'readonly',
    async (tx) => {
      const peerRecords = (await reqToPromise(
        tx.objectStore(PEERS_STORE).getAll(),
      )) as StoredPeerRecord[];
      const meta = (await reqToPromise(
        tx.objectStore(META_STORE).get(META_RECORD_ID),
      )) as StoredWorkspaceMeta | undefined;
      return { peerRecords, meta };
    },
  );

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

  const activeTickers =
    Array.isArray(result.meta?.activeTickers) &&
    result.meta.activeTickers.every((t) => typeof t === 'string')
      ? result.meta.activeTickers
      : null;

  return {
    activeTickers,
    peersByTicker,
    lastSavedAt: latestSavedAt,
  };
}

/**
 * Loads all locally cached peers and the last saved active ticker basket from Browser IndexedDB.
 * Automatically migrates existing records from the legacy `peerpace-local-db` store if present.
 */
export async function loadLocalWorkspaceFromDb(): Promise<{
  activeTickers: string[] | null;
  peersByTicker: Record<string, CompanyPeerData>;
  lastSavedAt: string | null;
  supported: boolean;
}> {
  const db = await openWorkspaceDb();
  if (!db) {
    return {
      activeTickers: null,
      peersByTicker: {},
      lastSavedAt: null,
      supported: false,
    };
  }

  try {
    const primary = await readWorkspaceFromOpenDb(db);
    if (
      primary &&
      (Object.keys(primary.peersByTicker).length > 0 ||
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
 * Clears all locally cached stock payloads from IndexedDB (does not delete guidance).
 */
export async function clearLocalPeerCacheDb(): Promise<boolean> {
  const db = await openWorkspaceDb();
  if (!db) return false;
  try {
    const res = await runTransaction(db, [PEERS_STORE, META_STORE], 'readwrite', async (tx) => {
      tx.objectStore(PEERS_STORE).clear();
      tx.objectStore(META_STORE).clear();
      return true;
    });
    return res === true;
  } finally {
    db.close();
  }
}

/**
 * Runtime guard validating a serialized CompanyPeerData object before restoring into state/IndexedDB.
 */
export function isValidPeerData(candidate: unknown): candidate is CompanyPeerData {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
  const obj = candidate as Partial<CompanyPeerData>;
  if (typeof obj.ticker !== 'string' || !/^[A-Z0-9&-]{1,20}$/.test(obj.ticker.trim().toUpperCase())) {
    return false;
  }
  if (typeof obj.companyName !== 'string' || !obj.companyName.trim()) return false;
  if (!Array.isArray(obj.weeklyPrices)) return false;
  if (!obj.screener || typeof obj.screener !== 'object') return false;
  const s = obj.screener;
  if (
    !s.quarters ||
    !Array.isArray(s.quarters.columns) ||
    !Array.isArray(s.quarters.rows) ||
    !s.profitLoss ||
    !Array.isArray(s.profitLoss.columns) ||
    !Array.isArray(s.profitLoss.rows) ||
    !s.topRatios ||
    typeof s.topRatios !== 'object'
  ) {
    return false;
  }
  return true;
}

/**
 * Serializes the full EquityPeerPace local workspace (cached stocks, active basket, and guidance)
 * into a portable, human-readable JSON file for backup or sharing across devices.
 */
export function createWorkspaceExportJson(params: {
  activeTickers: string[];
  peersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
}): string {
  const snapshot: EquityPeerPaceWorkspaceSnapshot = {
    app: 'EquityPeerPace',
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    activeTickers: [...params.activeTickers],
    peers: params.peersByTicker,
    guidanceByTicker: params.guidanceByTicker,
  };
  return JSON.stringify(snapshot, null, 2);
}

/**
 * Parses and strictly validates an imported EquityPeerPace Workspace JSON file.
 * Supports full EquityPeerPaceWorkspaceSnapshot (and legacy PeerPace) payloads as well as guidance-only backups gracefully.
 */
export function parseWorkspaceImportJson(rawText: string): {
  activeTickers: string[];
  peersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  peerCount: number;
  guidanceCount: number;
  exportedAt: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file: unable to parse workspace snapshot.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid workspace file: expected an EquityPeerPace JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  const peersByTicker: Record<string, CompanyPeerData> = {};

  const rawPeers = obj.peers;
  if (rawPeers && typeof rawPeers === 'object' && !Array.isArray(rawPeers)) {
    for (const [key, val] of Object.entries(rawPeers as Record<string, unknown>)) {
      if (isValidPeerData(val)) {
        const ticker = (val.ticker || key).toUpperCase().trim();
        peersByTicker[ticker] = { ...val, ticker };
      }
    }
  } else if (Array.isArray(rawPeers)) {
    for (const val of rawPeers) {
      if (isValidPeerData(val)) {
        const ticker = val.ticker.toUpperCase().trim();
        peersByTicker[ticker] = { ...val, ticker };
      }
    }
  }

  let guidanceByTicker: Record<string, ManagementGuidance> = {};
  let guidanceCount = 0;

  if (
    obj.guidanceByTicker &&
    typeof obj.guidanceByTicker === 'object' &&
    !Array.isArray(obj.guidanceByTicker) &&
    Object.keys(obj.guidanceByTicker as Record<string, unknown>).length > 0
  ) {
    try {
      const parsedGuidance = parseImportedGuidancePayload({
        guidanceByTicker: obj.guidanceByTicker,
      });
      guidanceByTicker = parsedGuidance.guidanceByTicker;
      guidanceCount = parsedGuidance.importedCount;
    } catch {
      // Allow workspace with valid peers even if guidance block is empty
    }
  }

  const peerTickers = Object.keys(peersByTicker);
  if (peerTickers.length === 0 && guidanceCount === 0) {
    throw new Error(
      'No valid EquityPeerPace stock datasets or guidance records were found in this JSON file.',
    );
  }

  const rawActiveTickers = Array.isArray(obj.activeTickers)
    ? obj.activeTickers
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.toUpperCase().trim())
        .filter((t) => /^[A-Z0-9&-]{1,20}$/.test(t))
    : [];

  const uniqueActive = Array.from(
    new Set(rawActiveTickers.length > 0 ? rawActiveTickers : peerTickers),
  ).slice(0, 15);

  return {
    activeTickers: uniqueActive,
    peersByTicker,
    guidanceByTicker,
    peerCount: peerTickers.length,
    guidanceCount,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
  };
}

/**
 * Formats an ISO timestamp into a concise, human-readable relative label for quiet metadata text.
 */
export function formatLocalSaveTimestamp(iso: string | null, nowMs = Date.now()): string {
  if (!iso) return 'Not saved yet';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return 'Saved locally';

  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  const d = new Date(parsed);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
