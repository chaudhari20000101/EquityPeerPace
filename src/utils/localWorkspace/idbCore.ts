import type { CompanyPeerData, SavedPeerList } from '../../types/financial.ts';

export const WORKSPACE_DB_NAME = 'equitypeerpace-local-db';
export const LEGACY_WORKSPACE_DB_NAME = 'peerpace-local-db';
export const WORKSPACE_DB_VERSION = 2;
export const WORKSPACE_SCHEMA_VERSION = 2;

export const PEERS_STORE = 'peers';
export const META_STORE = 'workspaceMeta';
export const SAVED_LISTS_STORE = 'savedPeerLists';
export const MARKET_CACHE_STORE = 'marketCache';
export const META_RECORD_ID = 'active-workspace';
export const MARKET_DIRECTORY_KEY = 'directory';

export const TICKER_PATTERN = /^[A-Z0-9&._-]{1,20}$/;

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

export function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

export function openWorkspaceDb(): Promise<IDBDatabase | null> {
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

export function runTransaction<T>(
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

export function reqToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function openExistingLegacyWorkspaceDb(): Promise<IDBDatabase | null> {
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

  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 140) : '';
  if (!name) return null;

  const tickers = Array.isArray(raw.tickers)
    ? Array.from(
        new Set(
          raw.tickers
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim().toUpperCase().replace(/\.(NS|BO)$/i, ''))
            .filter((t) => TICKER_PATTERN.test(t)),
        ),
      )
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
    normalized.sectorTag = raw.sectorTag.trim().slice(0, 100);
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
