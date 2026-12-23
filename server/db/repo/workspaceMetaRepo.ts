import { eq } from 'drizzle-orm';
import type {
  PeerListVisibility,
  SavedPeerList,
  UserChartSettings,
} from '../../../src/types/financial.ts';
import { normalizeSavedPeerList, sortSavedPeerLists } from '../../../src/utils/localWorkspaceDb.ts';
import type { AppDatabase } from '../index.ts';
import {
  appConfig,
  peerLists,
  screenerMarketCache,
  stockGuidance,
  stocks,
  userChartSettings,
} from '../schema.ts';
import { rowToSavedPeerList } from './rowMappers.ts';

export async function getAllPeerLists(db: AppDatabase): Promise<SavedPeerList[]> {
  const rows = await db.select().from(peerLists);
  return sortSavedPeerLists(rows.map(rowToSavedPeerList));
}

export async function upsertPeerList(
  db: AppDatabase,
  input: Partial<SavedPeerList>,
  owner?: { ownerId?: string | null; ownerLabel?: string },
): Promise<SavedPeerList | null> {
  const normalized = normalizeSavedPeerList(input);
  if (!normalized) return null;

  const visibility: PeerListVisibility = input.visibility === 'private' ? 'private' : 'public';
  const ownerLabel =
    (owner?.ownerLabel || input.ownerLabel || 'Admin').trim().slice(0, 60) || 'Admin';

  const record = {
    id: normalized.id,
    ownerId: owner?.ownerId ?? input.ownerId ?? null,
    ownerLabel,
    name: normalized.name,
    tickersJson: JSON.stringify(normalized.tickers),
    sectorTag: normalized.sectorTag ?? null,
    notes: normalized.notes ?? null,
    visibility,
    pinned: normalized.pinned ? 1 : 0,
    sourceIndustryPath: normalized.sourceIndustryPath ?? null,
    sourceIndustryName: normalized.sourceIndustryName ?? null,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
  };

  await db
    .insert(peerLists)
    .values(record)
    .onConflictDoUpdate({
      target: peerLists.id,
      set: {
        name: record.name,
        tickersJson: record.tickersJson,
        sectorTag: record.sectorTag,
        notes: record.notes,
        visibility: record.visibility,
        pinned: record.pinned,
        sourceIndustryPath: record.sourceIndustryPath,
        sourceIndustryName: record.sourceIndustryName,
        updatedAt: record.updatedAt,
      },
    });

  return {
    ...normalized,
    visibility,
    ...(record.ownerId ? { ownerId: record.ownerId } : {}),
    ownerLabel,
    source: 'admin',
  };
}

export async function deletePeerList(db: AppDatabase, id: string): Promise<boolean> {
  const existing = await db
    .select({ id: peerLists.id })
    .from(peerLists)
    .where(eq(peerLists.id, id))
    .limit(1);
  if (!existing[0]) return false;
  await db.delete(peerLists).where(eq(peerLists.id, id));
  return true;
}

export async function getChartSettings(
  db: AppDatabase,
  userId = 'default',
): Promise<UserChartSettings | null> {
  const rows = await db
    .select()
    .from(userChartSettings)
    .where(eq(userChartSettings.userId, userId))
    .limit(1);
  if (!rows[0]) return null;
  try {
    return JSON.parse(rows[0].settingsJson) as UserChartSettings;
  } catch {
    return null;
  }
}

export async function saveChartSettings(
  db: AppDatabase,
  settings: UserChartSettings,
  userId = 'default',
): Promise<UserChartSettings> {
  const nowIso = new Date().toISOString();
  await db
    .insert(userChartSettings)
    .values({
      userId,
      settingsJson: JSON.stringify(settings),
      updatedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: userChartSettings.userId,
      set: {
        settingsJson: JSON.stringify(settings),
        updatedAt: nowIso,
      },
    });
  return settings;
}

export async function getConfigValue(db: AppDatabase, key: string): Promise<string | null> {
  const rows = await db.select().from(appConfig).where(eq(appConfig.key, key)).limit(1);
  return rows[0]?.value ?? null;
}

export async function insertConfigIfAbsent(
  db: AppDatabase,
  key: string,
  value: string,
): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const res = await db
    .insert(appConfig)
    .values({ key, value, updatedAt: nowIso })
    .onConflictDoNothing({ target: appConfig.key })
    .returning({ key: appConfig.key });
  return res.length > 0;
}

export async function getDbStats(db: AppDatabase): Promise<{
  cachedStockCount: number;
  savedListCount: number;
  guidanceCount: number;
  marketCacheCount: number;
  lastUpdatedAt: string | null;
}> {
  const [stockRows, listRows, guidanceRows, marketRows] = await Promise.all([
    db.select({ fetchedAt: stocks.fetchedAt }).from(stocks),
    db.select({ updatedAt: peerLists.updatedAt }).from(peerLists),
    db.select({ updatedAt: stockGuidance.updatedAt }).from(stockGuidance),
    db.select({ fetchedAt: screenerMarketCache.fetchedAt }).from(screenerMarketCache),
  ]);

  const timestamps = [
    ...stockRows.map((r) => r.fetchedAt),
    ...listRows.map((r) => r.updatedAt),
    ...guidanceRows.map((r) => r.updatedAt),
  ].filter(Boolean);
  timestamps.sort();

  return {
    cachedStockCount: stockRows.length,
    savedListCount: listRows.length,
    guidanceCount: guidanceRows.length,
    marketCacheCount: marketRows.length,
    lastUpdatedAt: timestamps.length > 0 ? timestamps[timestamps.length - 1] : null,
  };
}
