import { eq } from 'drizzle-orm';
import type {
  ScreenerIndustryDetailResponse,
  ScreenerMarketDirectoryResponse,
} from '../../../src/types/financial.ts';
import type { AppDatabase } from '../index.ts';
import { screenerMarketCache } from '../schema.ts';

export async function getMarketDirectory(
  db: AppDatabase,
): Promise<ScreenerMarketDirectoryResponse | null> {
  const rows = await db
    .select()
    .from(screenerMarketCache)
    .where(eq(screenerMarketCache.cacheKey, 'directory'))
    .limit(1);
  if (!rows[0]) return null;
  try {
    const parsed = JSON.parse(rows[0].payloadJson) as ScreenerMarketDirectoryResponse;
    return { ...parsed, fromCache: true };
  } catch {
    return null;
  }
}

export async function saveMarketDirectory(
  db: AppDatabase,
  payload: ScreenerMarketDirectoryResponse,
): Promise<void> {
  const nowIso = payload.fetchedAt || new Date().toISOString();
  await db
    .insert(screenerMarketCache)
    .values({
      cacheKey: 'directory',
      kind: 'directory',
      payloadJson: JSON.stringify(payload),
      fetchedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: screenerMarketCache.cacheKey,
      set: {
        payloadJson: JSON.stringify(payload),
        fetchedAt: nowIso,
      },
    });
}

export async function getMarketIndustry(
  db: AppDatabase,
  cacheKey: string,
): Promise<ScreenerIndustryDetailResponse | null> {
  const rows = await db
    .select()
    .from(screenerMarketCache)
    .where(eq(screenerMarketCache.cacheKey, cacheKey))
    .limit(1);
  if (!rows[0]) return null;
  try {
    const parsed = JSON.parse(rows[0].payloadJson) as ScreenerIndustryDetailResponse;
    return { ...parsed, fromCache: true };
  } catch {
    return null;
  }
}

export async function saveMarketIndustry(
  db: AppDatabase,
  cacheKey: string,
  payload: ScreenerIndustryDetailResponse,
): Promise<void> {
  const nowIso = payload.fetchedAt || new Date().toISOString();
  await db
    .insert(screenerMarketCache)
    .values({
      cacheKey,
      kind: 'industry',
      payloadJson: JSON.stringify(payload),
      fetchedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: screenerMarketCache.cacheKey,
      set: {
        payloadJson: JSON.stringify(payload),
        fetchedAt: nowIso,
      },
    });
}
