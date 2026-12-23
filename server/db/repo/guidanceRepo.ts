import { desc, eq, inArray } from 'drizzle-orm';
import type {
  GuidanceArchiveSnapshot,
  ManagementGuidance,
} from '../../../src/types/financial.ts';
import {
  normalizeManagementGuidance,
  replaceAiGuidancePreservingManual,
  restoreAiGuidanceSnapshot,
} from '../../../src/utils/guidance.ts';
import type { AppDatabase } from '../index.ts';
import { guidanceSnapshots, stockGuidance } from '../schema.ts';
import {
  MAX_SNAPSHOTS_PER_TICKER,
  rowToGuidanceSnapshot,
} from './rowMappers.ts';

export async function getGuidance(
  db: AppDatabase,
  ticker: string,
): Promise<ManagementGuidance | null> {
  const rows = await db
    .select()
    .from(stockGuidance)
    .where(eq(stockGuidance.ticker, ticker.toUpperCase()))
    .limit(1);
  if (!rows[0]) return null;
  try {
    const parsed = JSON.parse(rows[0].guidanceJson) as ManagementGuidance;
    const normalized = normalizeManagementGuidance(parsed);
    return {
      ...normalized,
      aiFetchedAt: rows[0].aiFetchedAt ?? normalized.aiFetchedAt ?? null,
    };
  } catch {
    return null;
  }
}

export async function getAllGuidance(
  db: AppDatabase,
): Promise<Record<string, ManagementGuidance>> {
  const rows = await db.select().from(stockGuidance);
  const map: Record<string, ManagementGuidance> = {};
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.guidanceJson) as ManagementGuidance;
      const normalized = normalizeManagementGuidance(parsed);
      map[row.ticker] = {
        ...normalized,
        aiFetchedAt: row.aiFetchedAt ?? normalized.aiFetchedAt ?? null,
      };
    } catch {
      // Skip corrupt JSON rows safely
    }
  }
  return map;
}

export async function listGuidanceTickers(db: AppDatabase): Promise<string[]> {
  const rows = await db
    .select({ ticker: stockGuidance.ticker })
    .from(stockGuidance);
  return rows.map((row) => row.ticker);
}

export async function getGuidanceByTickers(
  db: AppDatabase,
  tickers: string[],
): Promise<Record<string, ManagementGuidance>> {
  const clean = Array.from(
    new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean)),
  );
  if (clean.length === 0) return {};

  const rows = await db
    .select()
    .from(stockGuidance)
    .where(inArray(stockGuidance.ticker, clean));

  const map: Record<string, ManagementGuidance> = {};
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.guidanceJson) as ManagementGuidance;
      const normalized = normalizeManagementGuidance(parsed);
      map[row.ticker] = {
        ...normalized,
        aiFetchedAt: row.aiFetchedAt ?? normalized.aiFetchedAt ?? null,
      };
    } catch {
      // Skip corrupt JSON rows safely
    }
  }
  return map;
}

export async function saveGuidance(
  db: AppDatabase,
  guidance: ManagementGuidance,
): Promise<ManagementGuidance> {
  const ticker = guidance.ticker.toUpperCase();
  const existing = await getGuidance(db, ticker);
  const normalized = normalizeManagementGuidance({
    ...guidance,
    ticker,
    aiFetchedAt: guidance.aiFetchedAt ?? existing?.aiFetchedAt ?? null,
  });
  const nowIso = new Date().toISOString();

  await db
    .insert(stockGuidance)
    .values({
      ticker,
      companyName: normalized.companyName || ticker,
      guidanceJson: JSON.stringify(normalized),
      aiFetchedAt: normalized.aiFetchedAt ?? null,
      updatedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: stockGuidance.ticker,
      set: {
        companyName: normalized.companyName || ticker,
        guidanceJson: JSON.stringify(normalized),
        aiFetchedAt: normalized.aiFetchedAt ?? null,
        updatedAt: nowIso,
      },
    });

  return normalized;
}

export async function replaceAiGuidanceWithArchive(
  db: AppDatabase,
  ticker: string,
  incomingAi: ManagementGuidance,
): Promise<{
  guidance: ManagementGuidance;
  archivedSnapshot: GuidanceArchiveSnapshot | null;
}> {
  const cleanTicker = ticker.toUpperCase();
  const existing = await getGuidance(db, cleanTicker);
  const nowIso = new Date().toISOString();

  const { merged, archivedAiSnapshot } = replaceAiGuidancePreservingManual(
    existing,
    { ...incomingAi, ticker: cleanTicker },
    nowIso,
  );

  if (archivedAiSnapshot) {
    await db.insert(guidanceSnapshots).values({
      id: archivedAiSnapshot.id,
      ticker: cleanTicker,
      snapshotJson: JSON.stringify(archivedAiSnapshot),
      aiFetchedAt: archivedAiSnapshot.aiFetchedAt,
      archivedAt: archivedAiSnapshot.archivedAt,
      entryCount: archivedAiSnapshot.entryCount,
      reason: archivedAiSnapshot.reason,
    });

    const allSnaps = await db
      .select({ id: guidanceSnapshots.id })
      .from(guidanceSnapshots)
      .where(eq(guidanceSnapshots.ticker, cleanTicker))
      .orderBy(desc(guidanceSnapshots.archivedAt));

    for (const stale of allSnaps.slice(MAX_SNAPSHOTS_PER_TICKER)) {
      await db.delete(guidanceSnapshots).where(eq(guidanceSnapshots.id, stale.id));
    }
  }

  const saved = await saveGuidance(db, {
    ...merged,
    aiFetchedAt: merged.aiFetchedAt ?? nowIso,
  });

  return {
    guidance: saved,
    archivedSnapshot: archivedAiSnapshot,
  };
}

export async function listGuidanceSnapshots(
  db: AppDatabase,
  ticker: string,
): Promise<GuidanceArchiveSnapshot[]> {
  const rows = await db
    .select()
    .from(guidanceSnapshots)
    .where(eq(guidanceSnapshots.ticker, ticker.toUpperCase()))
    .orderBy(desc(guidanceSnapshots.archivedAt))
    .limit(MAX_SNAPSHOTS_PER_TICKER);

  return rows
    .map(rowToGuidanceSnapshot)
    .filter((s): s is GuidanceArchiveSnapshot => s !== null);
}

export async function restoreGuidanceSnapshotById(
  db: AppDatabase,
  ticker: string,
  snapshotId: string,
): Promise<ManagementGuidance | null> {
  const cleanTicker = ticker.toUpperCase();
  const rows = await db
    .select()
    .from(guidanceSnapshots)
    .where(eq(guidanceSnapshots.id, snapshotId))
    .limit(1);

  const row = rows[0];
  if (!row || row.ticker !== cleanTicker) return null;

  const snapshot = rowToGuidanceSnapshot(row);
  if (!snapshot) return null;

  const current = await getGuidance(db, cleanTicker);
  const restored = restoreAiGuidanceSnapshot(current, snapshot);
  return saveGuidance(db, restored);
}
