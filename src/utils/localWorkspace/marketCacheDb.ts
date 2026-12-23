import type {
  ScreenerIndustryDetailResponse,
  ScreenerMarketDirectoryResponse,
} from '../../types/financial.ts';
import {
  MARKET_CACHE_STORE,
  MARKET_DIRECTORY_KEY,
  META_STORE,
  PEERS_STORE,
  openWorkspaceDb,
  reqToPromise,
  runTransaction,
} from './idbCore.ts';

interface StoredMarketCacheRecord {
  id: string;
  payload: ScreenerMarketDirectoryResponse | ScreenerIndustryDetailResponse;
  savedAt: string;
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
