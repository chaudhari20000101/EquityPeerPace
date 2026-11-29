import type {
  CompanyPeerData,
  EquityPeerPaceWorkspaceSnapshot,
  ManagementGuidance,
  SavedPeerList,
  ScreenerIndustryDetailResponse,
  ScreenerMarketDirectoryResponse,
} from '../types/financial.ts';
import { parseImportedGuidancePayload } from './guidance.ts';

export const WORKSPACE_DB_NAME = 'equitypeerpace-local-db';
export const LEGACY_WORKSPACE_DB_NAME = 'peerpace-local-db';
export const WORKSPACE_DB_VERSION = 2;
export const WORKSPACE_SCHEMA_VERSION = 2;

const PEERS_STORE = 'peers';
const META_STORE = 'workspaceMeta';
const SAVED_LISTS_STORE = 'savedPeerLists';
const MARKET_CACHE_STORE = 'marketCache';
const META_RECORD_ID = 'active-workspace';
const MARKET_DIRECTORY_KEY = 'directory';

const TICKER_PATTERN = /^[A-Z0-9&._-]{1,20}$/;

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

interface StoredMarketCacheRecord {
  id: string;
  payload: ScreenerMarketDirectoryResponse | ScreenerIndustryDetailResponse;
  savedAt: string;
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
        if (!db.objectStoreNames.contains(SAVED_LISTS_STORE)) {
          db.createObjectStore(SAVED_LISTS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(MARKET_CACHE_STORE)) {
          db.createObjectStore(MARKET_CACHE_STORE, { keyPath: 'id' });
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

/**
 * Validates and normalizes a SavedPeerList record from IndexedDB or JSON import.
 */
export function normalizeSavedPeerList(candidate: unknown): SavedPeerList | null {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const raw = candidate as Partial<SavedPeerList>;

  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
  if (!name) return null;

  const tickers = Array.isArray(raw.tickers)
    ? Array.from(
        new Set(
          raw.tickers
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().toUpperCase().replace(/\.(NS|BO)$/i, ''))
            .filter((t) => TICKER_PATTERN.test(t)),
        ),
      ).slice(0, 15)
    : [];

  if (tickers.length === 0) return null;

  const nowIso = new Date().toISOString();
  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim().slice(0, 80)
      : `list-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const createdAt =
    typeof raw.createdAt === 'string' && Number.isFinite(Date.parse(raw.createdAt))
      ? raw.createdAt
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === 'string' && Number.isFinite(Date.parse(raw.updatedAt))
      ? raw.updatedAt
      : createdAt;

  const normalized: SavedPeerList = {
    id,
    name,
    tickers,
    pinned: raw.pinned === true,
    createdAt,
    updatedAt,
  };

  if (typeof raw.sectorTag === 'string' && raw.sectorTag.trim()) {
    normalized.sectorTag = raw.sectorTag.trim().slice(0, 60);
  }
  if (typeof raw.notes === 'string' && raw.notes.trim()) {
    normalized.notes = raw.notes.trim().slice(0, 400);
  }
  if (
    typeof raw.sourceIndustryPath === 'string' &&
    /^\/market\/(?:[A-Za-z0-9_-]+\/)*$/.test(raw.sourceIndustryPath.trim())
  ) {
    normalized.sourceIndustryPath = raw.sourceIndustryPath.trim();
  }
  if (typeof raw.sourceIndustryName === 'string' && raw.sourceIndustryName.trim()) {
    normalized.sourceIndustryName = raw.sourceIndustryName.trim().slice(0, 100);
  }

  return normalized;
}

/**
 * Sorts saved peer lists with pinned lists first, followed by most recently updated.
 */
export function sortSavedPeerLists(lists: SavedPeerList[]): SavedPeerList[] {
  return [...lists].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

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

/**
 * Loads the locally cached Screener.in `/market/` industry directory from IndexedDB.
 */
export async function loadMarketDirectoryFromLocalDb(): Promise<ScreenerMarketDirectoryResponse | null> {
  const db = await openWorkspaceDb();
  if (!db) return null;
  try {
    if (!db.objectStoreNames.contains(MARKET_CACHE_STORE)) return null;
    const rec = await runTransaction(db, [MARKET_CACHE_STORE], 'readonly', async (tx) => {
      return (await reqToPromise(
        tx.objectStore(MARKET_CACHE_STORE).get(MARKET_DIRECTORY_KEY),
      )) as StoredMarketCacheRecord | undefined;
    });
    if (!rec?.payload || !('industries' in rec.payload) || !Array.isArray(rec.payload.industries)) {
      return null;
    }
    return { ...rec.payload, fromCache: true };
  } finally {
    db.close();
  }
}

/**
 * Saves the Screener.in `/market/` industry directory into IndexedDB for instant reopen.
 */
export async function saveMarketDirectoryToLocalDb(
  data: ScreenerMarketDirectoryResponse,
): Promise<boolean> {
  const db = await openWorkspaceDb();
  if (!db) return false;
  try {
    const res = await runTransaction(db, [MARKET_CACHE_STORE], 'readwrite', async (tx) => {
      const record: StoredMarketCacheRecord = {
        id: MARKET_DIRECTORY_KEY,
        payload: data,
        savedAt: new Date().toISOString(),
      };
      tx.objectStore(MARKET_CACHE_STORE).put(record);
      return true;
    });
    return res === true;
  } finally {
    db.close();
  }
}

/**
 * Loads a locally cached Screener.in industry company table from IndexedDB.
 */
export async function loadMarketIndustryFromLocalDb(
  industryPath: string,
  page = 1,
): Promise<ScreenerIndustryDetailResponse | null> {
  const db = await openWorkspaceDb();
  if (!db) return null;
  try {
    if (!db.objectStoreNames.contains(MARKET_CACHE_STORE)) return null;
    const key = `industry:${industryPath}:p${page}`;
    const rec = await runTransaction(db, [MARKET_CACHE_STORE], 'readonly', async (tx) => {
      return (await reqToPromise(
        tx.objectStore(MARKET_CACHE_STORE).get(key),
      )) as StoredMarketCacheRecord | undefined;
    });
    if (!rec?.payload || !('companies' in rec.payload) || !Array.isArray(rec.payload.companies)) {
      return null;
    }
    return { ...rec.payload, fromCache: true };
  } finally {
    db.close();
  }
}

/**
 * Saves a Screener.in industry company table into IndexedDB.
 */
export async function saveMarketIndustryToLocalDb(
  data: ScreenerIndustryDetailResponse,
): Promise<boolean> {
  const db = await openWorkspaceDb();
  if (!db) return false;
  try {
    const key = `industry:${data.industryPath}:p${data.page}`;
    const res = await runTransaction(db, [MARKET_CACHE_STORE], 'readwrite', async (tx) => {
      const record: StoredMarketCacheRecord = {
        id: key,
        payload: data,
        savedAt: new Date().toISOString(),
      };
      tx.objectStore(MARKET_CACHE_STORE).put(record);
      return true;
    });
    return res === true;
  } finally {
    db.close();
  }
}

/**
 * Clears all locally cached stock payloads from IndexedDB (does not delete guidance or saved peer lists).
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
  if (typeof obj.ticker !== 'string' || !TICKER_PATTERN.test(obj.ticker.trim().toUpperCase())) {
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
 * Serializes the full EquityPeerPace local workspace (cached stocks, saved peer lists, active basket, and guidance)
 * into a portable, human-readable JSON file for backup or sharing across devices.
 */
export function createWorkspaceExportJson(params: {
  activeTickers: string[];
  peersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists?: SavedPeerList[];
}): string {
  const snapshot: EquityPeerPaceWorkspaceSnapshot = {
    app: 'EquityPeerPace',
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    activeTickers: [...params.activeTickers],
    peers: params.peersByTicker,
    guidanceByTicker: params.guidanceByTicker,
    ...(params.savedPeerLists && params.savedPeerLists.length > 0
      ? { savedPeerLists: params.savedPeerLists }
      : {}),
  };
  return JSON.stringify(snapshot, null, 2);
}

/**
 * Parses and strictly validates an imported EquityPeerPace Workspace JSON file.
 * Supports v1 and v2 snapshots (including Saved Peer Lists) as well as legacy PeerPace backups.
 */
export function parseWorkspaceImportJson(rawText: string): {
  activeTickers: string[];
  peersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists: SavedPeerList[];
  peerCount: number;
  guidanceCount: number;
  savedListCount: number;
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
      // Allow workspace with valid peers/lists even if guidance block is empty
    }
  }

  const savedPeerLists: SavedPeerList[] = [];
  if (Array.isArray(obj.savedPeerLists)) {
    const seenIds = new Set<string>();
    for (const item of obj.savedPeerLists) {
      const normalized = normalizeSavedPeerList(item);
      if (normalized && !seenIds.has(normalized.id)) {
        seenIds.add(normalized.id);
        savedPeerLists.push(normalized);
      }
    }
  }

  const peerTickers = Object.keys(peersByTicker);
  if (peerTickers.length === 0 && guidanceCount === 0 && savedPeerLists.length === 0) {
    throw new Error(
      'No valid EquityPeerPace stock datasets, saved peer lists, or guidance records were found in this JSON file.',
    );
  }

  const rawActiveTickers = Array.isArray(obj.activeTickers)
    ? obj.activeTickers
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.toUpperCase().trim())
        .filter((t) => TICKER_PATTERN.test(t))
    : [];

  const uniqueActive = Array.from(
    new Set(rawActiveTickers.length > 0 ? rawActiveTickers : peerTickers),
  ).slice(0, 15);

  return {
    activeTickers: uniqueActive,
    peersByTicker,
    guidanceByTicker,
    savedPeerLists: sortSavedPeerLists(savedPeerLists),
    peerCount: peerTickers.length,
    guidanceCount,
    savedListCount: savedPeerLists.length,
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

/**
 * Formats a stock's last fetched timestamp into a compact calendar date (e.g. "28 Nov 2026").
 */
export function formatFetchDateShort(iso: string | null | undefined): string {
  if (!iso) return 'Not fetched';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return 'Cached';
  return new Date(parsed).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
