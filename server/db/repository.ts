import crypto from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type {
  CompanyPeerData,
  FeedbackAdminStatus,
  FeedbackCategory,
  FeedbackDiagnostics,
  FeedbackInboxItem,
  GuidanceArchiveSnapshot,
  ManagementGuidance,
  PeerListVisibility,
  PriceDataSource,
  PublicRoadmapItem,
  PublicStockRequestItem,
  RoadmapStatus,
  SavedPeerList,
  ScreenerData,
  ScreenerIndustryDetailResponse,
  ScreenerMarketDirectoryResponse,
  UserChartSettings,
  WeeklyPricePoint,
} from '../../src/types/financial.ts';
import {
  normalizeManagementGuidance,
  replaceAiGuidancePreservingManual,
  restoreAiGuidanceSnapshot,
} from '../../src/utils/guidance.ts';
import {
  isValidFeedbackAdminStatus,
  isValidFeedbackCategory,
  isValidRoadmapStatus,
  sortPublicRoadmapItems,
  stripFeedbackItemForPublicRoadmap,
  stripFeedbackItemForStockQueue,
  type ValidatedFeedbackSubmission,
} from '../../src/utils/feedback.ts';
import { normalizeSavedPeerList, sortSavedPeerLists } from '../../src/utils/localWorkspaceDb.ts';
import type { AppDatabase } from './index.ts';
import {
  appConfig,
  featureUpvotes,
  feedbackItems,
  guidanceSnapshots,
  peerLists,
  screenerMarketCache,
  stockGuidance,
  stocks,
  userChartSettings,
} from './schema.ts';

const MAX_SNAPSHOTS_PER_TICKER = 5;

function rowToCompanyPeerData(row: typeof stocks.$inferSelect): CompanyPeerData {
  const screener = JSON.parse(row.screenerJson) as ScreenerData;
  const weeklyPrices = JSON.parse(row.weeklyPricesJson) as WeeklyPricePoint[];

  return {
    ticker: row.ticker,
    yahooSymbol: row.yahooSymbol,
    companyName: row.companyName,
    latestPrice: row.latestPrice ?? null,
    dayChangePct: row.dayChangePct ?? null,
    currency: row.currency || 'INR',
    weeklyPrices: Array.isArray(weeklyPrices) ? weeklyPrices : [],
    screener,
    fetchedAt: row.fetchedAt,
    fundamentalsFetchedAt: row.fundamentalsFetchedAt ?? row.fetchedAt,
    pricesFetchedAt: row.pricesFetchedAt ?? (weeklyPrices.length > 0 ? row.fetchedAt : null),
    lastFetchError: row.lastError ?? null,
    lastFetchAttemptAt: row.lastAttemptAt ?? null,
    dataSource: row.dataSource === 'screener_html' ? 'screener_html' : 'live',
    priceHistoryStatus: row.priceHistoryStatus === 'unavailable' ? 'unavailable' : 'live',
    priceSource: (row.priceSource as PriceDataSource) || 'yahoo',
    ...(row.sourceNote ? { sourceNote: row.sourceNote } : {}),
  };
}

function rowToSavedPeerList(row: typeof peerLists.$inferSelect): SavedPeerList {
  let tickers: string[] = [];
  try {
    const parsed = JSON.parse(row.tickersJson);
    if (Array.isArray(parsed)) {
      tickers = parsed.filter((t): t is string => typeof t === 'string');
    }
  } catch {
    tickers = [];
  }

  return {
    id: row.id,
    name: row.name,
    tickers,
    ...(row.sectorTag ? { sectorTag: row.sectorTag } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
    visibility: row.visibility === 'private' ? 'private' : 'public',
    ...(row.ownerId ? { ownerId: row.ownerId } : {}),
    ownerLabel: row.ownerLabel || 'Admin',
    source: 'admin',
    pinned: row.pinned === 1,
    ...(row.sourceIndustryPath ? { sourceIndustryPath: row.sourceIndustryPath } : {}),
    ...(row.sourceIndustryName ? { sourceIndustryName: row.sourceIndustryName } : {}),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToGuidanceSnapshot(
  row: typeof guidanceSnapshots.$inferSelect,
): GuidanceArchiveSnapshot | null {
  try {
    const parsed = JSON.parse(row.snapshotJson) as Partial<GuidanceArchiveSnapshot>;
    return {
      id: row.id,
      ticker: row.ticker,
      aiFetchedAt: row.aiFetchedAt ?? null,
      archivedAt: row.archivedAt,
      entryCount: row.entryCount ?? (Array.isArray(parsed.entries) ? parsed.entries.length : 0),
      reason: row.reason || 'pre_refetch_archive',
      horizonLabel: parsed.horizonLabel,
      sourceSummary: parsed.sourceSummary,
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      drivers: Array.isArray(parsed.drivers) ? parsed.drivers : [],
      statements: Array.isArray(parsed.statements) ? parsed.statements : [],
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
    };
  } catch {
    return null;
  }
}

function rowToFeedbackInboxItem(row: typeof feedbackItems.$inferSelect): FeedbackInboxItem {
  let diagnostics: FeedbackDiagnostics | null = null;
  if (row.diagnosticsJson) {
    try {
      const parsed = JSON.parse(row.diagnosticsJson) as FeedbackDiagnostics;
      if (parsed && typeof parsed === 'object') diagnostics = parsed;
    } catch {
      diagnostics = null;
    }
  }

  return {
    id: row.id,
    category: isValidFeedbackCategory(row.category) ? row.category : 'general_message',
    title: row.title,
    description: row.description,
    requestedTicker: row.requestedTicker ?? null,
    contactEmail: row.contactEmail ?? null,
    authorName: row.authorName ?? null,
    authorUid: row.authorUid ?? null,
    diagnostics,
    adminStatus: isValidFeedbackAdminStatus(row.adminStatus) ? row.adminStatus : 'new',
    roadmapStatus: isValidRoadmapStatus(row.roadmapStatus) ? row.roadmapStatus : 'under_review',
    isPublicRoadmap: row.isPublicRoadmap === 1,
    adminReplyNote: row.adminReplyNote ?? null,
    upvoteCount: row.upvoteCount ?? 0,
    requestCount: row.requestCount ?? 1,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class WorkspaceRepository {
  private readonly db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  // ---------------------------------------------------------------------------
  // Shared Stocks Table (Fundamentals + Prices with Independent Timestamps)
  // ---------------------------------------------------------------------------

  async getStock(ticker: string): Promise<CompanyPeerData | null> {
    const rows = await this.db
      .select()
      .from(stocks)
      .where(eq(stocks.ticker, ticker.toUpperCase()))
      .limit(1);
    return rows[0] ? rowToCompanyPeerData(rows[0]) : null;
  }

  async getStocksByTickers(tickers: string[]): Promise<Record<string, CompanyPeerData>> {
    const normalized = Array.from(
      new Set(
        tickers
          .map((t) => t.trim().toUpperCase())
          .filter(Boolean),
      ),
    );
    if (normalized.length === 0) return {};

    const map: Record<string, CompanyPeerData> = {};
    const CHUNK_SIZE = 100;
    for (let i = 0; i < normalized.length; i += CHUNK_SIZE) {
      const chunk = normalized.slice(i, i + CHUNK_SIZE);
      const rows = await this.db
        .select()
        .from(stocks)
        .where(inArray(stocks.ticker, chunk));
      for (const row of rows) {
        map[row.ticker] = rowToCompanyPeerData(row);
      }
    }
    return map;
  }

  /**
   * Returns lightweight stock summaries for ALL cached stocks using SQLite json_extract,
   * avoiding transferring multi-megabyte Screener tables & 5-year weekly price arrays during
   * initial workspace bootstrap (cuts payload from ~60MB to <1MB for 2,500+ stocks).
   */
  async getAllStockSummaries(): Promise<Record<string, CompanyPeerData>> {
    const rows = await this.db
      .select({
        ticker: stocks.ticker,
        yahooSymbol: stocks.yahooSymbol,
        companyName: stocks.companyName,
        currency: stocks.currency,
        latestPrice: stocks.latestPrice,
        dayChangePct: stocks.dayChangePct,
        dataSource: stocks.dataSource,
        priceHistoryStatus: stocks.priceHistoryStatus,
        priceSource: stocks.priceSource,
        sourceNote: stocks.sourceNote,
        fundamentalsFetchedAt: stocks.fundamentalsFetchedAt,
        pricesFetchedAt: stocks.pricesFetchedAt,
        fetchedAt: stocks.fetchedAt,
        lastError: stocks.lastError,
        lastAttemptAt: stocks.lastAttemptAt,
        screenerSourceType: sql<string | null>`json_extract(${stocks.screenerJson}, '$.sourceType')`,
        screenerUrl: sql<string | null>`json_extract(${stocks.screenerJson}, '$.screenerUrl')`,
        basicIndustry: sql<string | null>`json_extract(${stocks.screenerJson}, '$.basicIndustry')`,
        marketCapCr: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.marketCapCr')`,
        screenerPrice: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.currentPrice')`,
        stockPE: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.stockPE')`,
        rocePct: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.rocePct')`,
        roePct: sql<number | null>`json_extract(${stocks.screenerJson}, '$.topRatios.roePct')`,
        latestQuarter: sql<string | null>`json_extract(${stocks.screenerJson}, '$.quarters.columns[#-1]')`,
      })
      .from(stocks)
      .orderBy(desc(stocks.fetchedAt));

    const toFiniteOrNull = (val: unknown): number | null => {
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string' && val.trim() !== '') {
        const parsed = Number(val);
        return Number.isFinite(parsed) ? parsed : null;
      }
      return null;
    };

    const emptyTable = { columns: [] as string[], rows: [] };
    const map: Record<string, CompanyPeerData> = {};

    for (const row of rows) {
      const latestQuarter =
        typeof row.latestQuarter === 'string' && row.latestQuarter.trim()
          ? row.latestQuarter.trim()
          : null;
      const basicIndustry =
        typeof row.basicIndustry === 'string' && row.basicIndustry.trim()
          ? row.basicIndustry.trim()
          : undefined;
      const sourceType =
        row.screenerSourceType === 'standalone' ? 'standalone' : 'consolidated';
      const screenerUrl =
        typeof row.screenerUrl === 'string' && row.screenerUrl.trim()
          ? row.screenerUrl.trim()
          : `https://www.screener.in/company/${encodeURIComponent(row.ticker)}/${sourceType}/`;

      map[row.ticker] = {
        ticker: row.ticker,
        yahooSymbol: row.yahooSymbol,
        companyName: row.companyName,
        latestPrice: row.latestPrice ?? null,
        dayChangePct: row.dayChangePct ?? null,
        currency: row.currency || 'INR',
        weeklyPrices: [],
        screener: {
          ticker: row.ticker,
          companyName: row.companyName,
          sourceType,
          screenerUrl,
          ...(basicIndustry ? { basicIndustry } : {}),
          topRatios: {
            marketCapCr: toFiniteOrNull(row.marketCapCr),
            currentPrice: toFiniteOrNull(row.screenerPrice) ?? row.latestPrice ?? null,
            high52W: null,
            low52W: null,
            stockPE: toFiniteOrNull(row.stockPE),
            bookValue: null,
            dividendYieldPct: null,
            rocePct: toFiniteOrNull(row.rocePct),
            roePct: toFiniteOrNull(row.roePct),
            faceValue: null,
          },
          quarters: {
            columns: latestQuarter ? [latestQuarter] : [],
            rows: [],
          },
          profitLoss: emptyTable,
          balanceSheet: emptyTable,
          cashFlow: emptyTable,
          ratios: emptyTable,
          shareholdingQuarterly: emptyTable,
        },
        fetchedAt: row.fetchedAt,
        fundamentalsFetchedAt: row.fundamentalsFetchedAt ?? row.fetchedAt,
        pricesFetchedAt: row.pricesFetchedAt ?? null,
        lastFetchError: row.lastError ?? null,
        lastFetchAttemptAt: row.lastAttemptAt ?? null,
        dataSource: row.dataSource === 'screener_html' ? 'screener_html' : 'live',
        priceHistoryStatus: row.priceHistoryStatus === 'unavailable' ? 'unavailable' : 'live',
        priceSource: (row.priceSource as PriceDataSource) || 'yahoo',
        ...(row.sourceNote ? { sourceNote: row.sourceNote } : {}),
        isSummaryOnly: true,
      };
    }

    return map;
  }

  async getAllStocks(): Promise<Record<string, CompanyPeerData>> {
    const rows = await this.db.select().from(stocks).orderBy(desc(stocks.fetchedAt));
    const map: Record<string, CompanyPeerData> = {};
    for (const row of rows) {
      map[row.ticker] = rowToCompanyPeerData(row);
    }
    return map;
  }

  async upsertStock(peer: CompanyPeerData): Promise<CompanyPeerData> {
    const ticker = peer.ticker.toUpperCase();
    const nowIso = peer.fetchedAt || new Date().toISOString();
    const fundamentalsFetchedAt = peer.fundamentalsFetchedAt ?? nowIso;
    const pricesFetchedAt =
      peer.pricesFetchedAt !== undefined
        ? peer.pricesFetchedAt
        : peer.weeklyPrices.length > 0
          ? nowIso
          : null;

    const record = {
      ticker,
      yahooSymbol: peer.yahooSymbol || `${ticker}.NS`,
      companyName: peer.companyName || ticker,
      currency: peer.currency || 'INR',
      latestPrice: peer.latestPrice ?? null,
      dayChangePct: peer.dayChangePct ?? null,
      screenerJson: JSON.stringify(peer.screener),
      weeklyPricesJson: JSON.stringify(peer.weeklyPrices ?? []),
      dataSource: peer.dataSource === 'screener_html' ? 'screener_html' : 'live',
      priceHistoryStatus:
        peer.priceHistoryStatus === 'unavailable' || (peer.weeklyPrices?.length ?? 0) === 0
          ? 'unavailable'
          : 'live',
      priceSource: peer.priceSource || (peer.weeklyPrices.length > 0 ? 'yahoo' : 'unavailable'),
      sourceNote: peer.sourceNote ?? null,
      fundamentalsFetchedAt,
      pricesFetchedAt,
      fetchedAt: nowIso,
      lastError: null,
      lastAttemptAt: nowIso,
    };

    await this.db
      .insert(stocks)
      .values(record)
      .onConflictDoUpdate({
        target: stocks.ticker,
        set: {
          yahooSymbol: record.yahooSymbol,
          companyName: record.companyName,
          currency: record.currency,
          latestPrice: record.latestPrice,
          dayChangePct: record.dayChangePct,
          screenerJson: record.screenerJson,
          weeklyPricesJson: record.weeklyPricesJson,
          dataSource: record.dataSource,
          priceHistoryStatus: record.priceHistoryStatus,
          priceSource: record.priceSource,
          sourceNote: record.sourceNote,
          fundamentalsFetchedAt: record.fundamentalsFetchedAt,
          pricesFetchedAt: record.pricesFetchedAt,
          fetchedAt: record.fetchedAt,
          lastError: null,
          lastAttemptAt: record.lastAttemptAt,
        },
      });

    return {
      ...peer,
      ticker,
      fetchedAt: nowIso,
      fundamentalsFetchedAt,
      pricesFetchedAt,
      lastFetchError: null,
      lastFetchAttemptAt: nowIso,
    };
  }

  /**
   * Atomically replaces ONLY Screener fundamentals while preserving existing weekly prices
   * and `pricesFetchedAt`.
   */
  async updateStockFundamentals(
    ticker: string,
    screener: ScreenerData,
    options?: {
      dataSource?: 'live' | 'screener_html';
      sourceNote?: string;
      fetchedAt?: string;
    },
  ): Promise<CompanyPeerData> {
    const cleanTicker = ticker.toUpperCase();
    const nowIso = options?.fetchedAt || new Date().toISOString();
    const existing = await this.getStock(cleanTicker);

    const nextPeer: CompanyPeerData = {
      ticker: cleanTicker,
      yahooSymbol: existing?.yahooSymbol || `${cleanTicker}.NS`,
      companyName: screener.companyName || existing?.companyName || cleanTicker,
      latestPrice:
        existing && existing.weeklyPrices.length > 0
          ? existing.latestPrice
          : screener.topRatios.currentPrice,
      dayChangePct: existing?.dayChangePct ?? null,
      currency: existing?.currency || 'INR',
      weeklyPrices: existing?.weeklyPrices ?? [],
      screener,
      fetchedAt: nowIso,
      fundamentalsFetchedAt: nowIso,
      pricesFetchedAt: existing?.pricesFetchedAt ?? null,
      dataSource: options?.dataSource ?? 'live',
      priceHistoryStatus:
        existing && existing.weeklyPrices.length > 0 ? 'live' : 'unavailable',
      priceSource:
        existing && existing.weeklyPrices.length > 0
          ? existing.priceSource || 'yahoo'
          : 'unavailable',
      ...(options?.sourceNote
        ? { sourceNote: options.sourceNote }
        : existing?.sourceNote
          ? { sourceNote: existing.sourceNote }
          : {}),
    };

    return this.upsertStock(nextPeer);
  }

  /**
   * Atomically replaces ONLY weekly prices while preserving existing Screener fundamentals
   * and `fundamentalsFetchedAt`.
   */
  async updateStockPrices(
    ticker: string,
    prices: {
      yahooSymbol: string;
      latestPrice: number | null;
      dayChangePct: number | null;
      currency: string;
      weeklyPrices: WeeklyPricePoint[];
      priceSource: PriceDataSource;
      sourceNote?: string;
      fetchedAt?: string;
    },
  ): Promise<CompanyPeerData | null> {
    const cleanTicker = ticker.toUpperCase();
    const existing = await this.getStock(cleanTicker);
    if (!existing) return null;

    const nowIso = prices.fetchedAt || new Date().toISOString();
    const nextPeer: CompanyPeerData = {
      ...existing,
      yahooSymbol: prices.yahooSymbol || existing.yahooSymbol,
      latestPrice: prices.latestPrice ?? existing.latestPrice,
      dayChangePct: prices.dayChangePct,
      currency: prices.currency || existing.currency,
      weeklyPrices: prices.weeklyPrices,
      priceHistoryStatus: prices.weeklyPrices.length > 0 ? 'live' : 'unavailable',
      priceSource: prices.weeklyPrices.length > 0 ? prices.priceSource : 'unavailable',
      fetchedAt: nowIso,
      fundamentalsFetchedAt: existing.fundamentalsFetchedAt ?? existing.fetchedAt,
      pricesFetchedAt: nowIso,
      ...(prices.sourceNote ? { sourceNote: prices.sourceNote } : {}),
    };

    return this.upsertStock(nextPeer);
  }

  /**
   * Records a failed fetch attempt without touching or wiping any stored financial/price data.
   */
  async recordStockFetchError(ticker: string, errorMessage: string): Promise<void> {
    const cleanTicker = ticker.toUpperCase();
    const nowIso = new Date().toISOString();
    await this.db
      .update(stocks)
      .set({
        lastError: errorMessage.slice(0, 500),
        lastAttemptAt: nowIso,
      })
      .where(eq(stocks.ticker, cleanTicker));
  }

  // ---------------------------------------------------------------------------
  // Shared Stock Guidance + Archived AI Snapshots
  // ---------------------------------------------------------------------------

  async getGuidance(ticker: string): Promise<ManagementGuidance | null> {
    const rows = await this.db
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

  async getAllGuidance(): Promise<Record<string, ManagementGuidance>> {
    const rows = await this.db.select().from(stockGuidance);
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

  async listGuidanceTickers(): Promise<string[]> {
    const rows = await this.db
      .select({ ticker: stockGuidance.ticker })
      .from(stockGuidance);
    return rows.map((row) => row.ticker);
  }

  async getGuidanceByTickers(
    tickers: string[],
  ): Promise<Record<string, ManagementGuidance>> {
    const clean = Array.from(
      new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean)),
    );
    if (clean.length === 0) return {};

    const rows = await this.db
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

  /**
   * Saves user-edited / manual / document guidance directly to DB without wiping AI timestamp.
   */
  async saveGuidance(guidance: ManagementGuidance): Promise<ManagementGuidance> {
    const ticker = guidance.ticker.toUpperCase();
    const existing = await this.getGuidance(ticker);
    const normalized = normalizeManagementGuidance({
      ...guidance,
      ticker,
      aiFetchedAt: guidance.aiFetchedAt ?? existing?.aiFetchedAt ?? null,
    });
    const nowIso = new Date().toISOString();

    await this.db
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

  /**
   * Replaces ONLY prior `ai_web` entries with freshly fetched AI guidance, preserves all
   * `manual` and `document` entries untouched, and archives the prior AI snapshot before overwriting.
   */
  async replaceAiGuidanceWithArchive(
    ticker: string,
    incomingAi: ManagementGuidance,
  ): Promise<{
    guidance: ManagementGuidance;
    archivedSnapshot: GuidanceArchiveSnapshot | null;
  }> {
    const cleanTicker = ticker.toUpperCase();
    const existing = await this.getGuidance(cleanTicker);
    const nowIso = new Date().toISOString();

    const { merged, archivedAiSnapshot } = replaceAiGuidancePreservingManual(
      existing,
      { ...incomingAi, ticker: cleanTicker },
      nowIso,
    );

    if (archivedAiSnapshot) {
      await this.db.insert(guidanceSnapshots).values({
        id: archivedAiSnapshot.id,
        ticker: cleanTicker,
        snapshotJson: JSON.stringify(archivedAiSnapshot),
        aiFetchedAt: archivedAiSnapshot.aiFetchedAt,
        archivedAt: archivedAiSnapshot.archivedAt,
        entryCount: archivedAiSnapshot.entryCount,
        reason: archivedAiSnapshot.reason,
      });

      // Prune older snapshots beyond MAX_SNAPSHOTS_PER_TICKER
      const allSnaps = await this.db
        .select({ id: guidanceSnapshots.id })
        .from(guidanceSnapshots)
        .where(eq(guidanceSnapshots.ticker, cleanTicker))
        .orderBy(desc(guidanceSnapshots.archivedAt));

      for (const stale of allSnaps.slice(MAX_SNAPSHOTS_PER_TICKER)) {
        await this.db.delete(guidanceSnapshots).where(eq(guidanceSnapshots.id, stale.id));
      }
    }

    const saved = await this.saveGuidance({
      ...merged,
      aiFetchedAt: merged.aiFetchedAt ?? nowIso,
    });

    return {
      guidance: saved,
      archivedSnapshot: archivedAiSnapshot,
    };
  }

  async listGuidanceSnapshots(ticker: string): Promise<GuidanceArchiveSnapshot[]> {
    const rows = await this.db
      .select()
      .from(guidanceSnapshots)
      .where(eq(guidanceSnapshots.ticker, ticker.toUpperCase()))
      .orderBy(desc(guidanceSnapshots.archivedAt))
      .limit(MAX_SNAPSHOTS_PER_TICKER);

    return rows
      .map(rowToGuidanceSnapshot)
      .filter((s): s is GuidanceArchiveSnapshot => s !== null);
  }

  async restoreGuidanceSnapshotById(
    ticker: string,
    snapshotId: string,
  ): Promise<ManagementGuidance | null> {
    const cleanTicker = ticker.toUpperCase();
    const rows = await this.db
      .select()
      .from(guidanceSnapshots)
      .where(eq(guidanceSnapshots.id, snapshotId))
      .limit(1);

    const row = rows[0];
    if (!row || row.ticker !== cleanTicker) return null;

    const snapshot = rowToGuidanceSnapshot(row);
    if (!snapshot) return null;

    const current = await this.getGuidance(cleanTicker);
    const restored = restoreAiGuidanceSnapshot(current, snapshot);
    return this.saveGuidance(restored);
  }

  // ---------------------------------------------------------------------------
  // Screener.in /market/ Shared Cache
  // ---------------------------------------------------------------------------

  async getMarketDirectory(): Promise<ScreenerMarketDirectoryResponse | null> {
    const rows = await this.db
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

  async saveMarketDirectory(payload: ScreenerMarketDirectoryResponse): Promise<void> {
    const nowIso = payload.fetchedAt || new Date().toISOString();
    await this.db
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

  async getMarketIndustry(cacheKey: string): Promise<ScreenerIndustryDetailResponse | null> {
    const rows = await this.db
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

  async saveMarketIndustry(
    cacheKey: string,
    payload: ScreenerIndustryDetailResponse,
  ): Promise<void> {
    const nowIso = payload.fetchedAt || new Date().toISOString();
    await this.db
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

  // ---------------------------------------------------------------------------
  // Saved Peer Lists (Default visibility = 'public')
  // ---------------------------------------------------------------------------

  async getAllPeerLists(): Promise<SavedPeerList[]> {
    const rows = await this.db.select().from(peerLists);
    return sortSavedPeerLists(rows.map(rowToSavedPeerList));
  }

  async upsertPeerList(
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

    await this.db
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

  async deletePeerList(id: string): Promise<boolean> {
    const existing = await this.db
      .select({ id: peerLists.id })
      .from(peerLists)
      .where(eq(peerLists.id, id))
      .limit(1);
    if (!existing[0]) return false;
    await this.db.delete(peerLists).where(eq(peerLists.id, id));
    return true;
  }

  // ---------------------------------------------------------------------------
  // User Chart Settings
  // ---------------------------------------------------------------------------

  async getChartSettings(userId = 'default'): Promise<UserChartSettings | null> {
    const rows = await this.db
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

  async saveChartSettings(
    settings: UserChartSettings,
    userId = 'default',
  ): Promise<UserChartSettings> {
    const nowIso = new Date().toISOString();
    await this.db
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

  // ---------------------------------------------------------------------------
  // Server App Config (e.g. claimed first-run Admin credential hash)
  // ---------------------------------------------------------------------------

  async getConfigValue(key: string): Promise<string | null> {
    const rows = await this.db
      .select()
      .from(appConfig)
      .where(eq(appConfig.key, key))
      .limit(1);
    return rows[0]?.value ?? null;
  }

  /**
   * Atomically inserts a config key ONLY if it does not exist yet (prevents race on first-run bootstrap).
   */
  async insertConfigIfAbsent(key: string, value: string): Promise<boolean> {
    const nowIso = new Date().toISOString();
    const res = await this.db
      .insert(appConfig)
      .values({ key, value, updatedAt: nowIso })
      .onConflictDoNothing({ target: appConfig.key })
      .returning({ key: appConfig.key });
    return res.length > 0;
  }

  // ---------------------------------------------------------------------------
  // Community Feedback, Public Feature Roadmap, Stock Queue & Admin Inbox
  // ---------------------------------------------------------------------------

  async createFeedbackItem(
    submission: ValidatedFeedbackSubmission,
    options?: {
      authorName?: string | null;
      authorUid?: string | null;
      voterKey?: string | null;
    },
  ): Promise<{ item: FeedbackInboxItem; mergedExistingRequest: boolean }> {
    const nowIso = new Date().toISOString();

    // Deduplicate active pending stock fetch requests for the same ticker by bumping demand count
    if (submission.category === 'stock_request' && submission.requestedTicker) {
      const existingRows = await this.db
        .select()
        .from(feedbackItems)
        .where(
          and(
            eq(feedbackItems.category, 'stock_request'),
            eq(feedbackItems.requestedTicker, submission.requestedTicker),
            inArray(feedbackItems.adminStatus, ['new', 'reviewed', 'in_progress']),
          ),
        )
        .limit(1);

      if (existingRows[0]) {
        const existing = existingRows[0];
        const nextCount = (existing.requestCount ?? 1) + 1;
        const customNote =
          submission.description &&
          !submission.description.startsWith('Requested Admin fetch for ') &&
          !existing.description.includes(submission.description)
            ? `${existing.description}\n• ${submission.description}`.slice(0, 2000)
            : existing.description;

        await this.db
          .update(feedbackItems)
          .set({
            requestCount: nextCount,
            description: customNote,
            contactEmail: existing.contactEmail || submission.contactEmail || null,
            updatedAt: nowIso,
          })
          .where(eq(feedbackItems.id, existing.id));

        const updatedRows = await this.db
          .select()
          .from(feedbackItems)
          .where(eq(feedbackItems.id, existing.id))
          .limit(1);
        return {
          item: rowToFeedbackInboxItem(updatedRows[0] ?? existing),
          mergedExistingRequest: true,
        };
      }
    }

    const id = `fb_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const isFeature = submission.category === 'feature_request';
    const initialVoter = isFeature && options?.voterKey ? options.voterKey : null;

    // If a stock_request is for an already-cached ticker, still allow user request if stale,
    // or track status cleanly as 'new' so Admin can refresh or reply.
    const record = {
      id,
      category: submission.category,
      title: submission.title,
      description: submission.description,
      requestedTicker: submission.requestedTicker,
      contactEmail: submission.contactEmail,
      authorName: options?.authorName ? options.authorName.trim().slice(0, 80) : null,
      authorUid: options?.authorUid ? options.authorUid.trim().slice(0, 128) : null,
      diagnosticsJson: submission.diagnostics ? JSON.stringify(submission.diagnostics) : null,
      adminStatus: 'new' as FeedbackAdminStatus,
      roadmapStatus: 'under_review' as RoadmapStatus,
      isPublicRoadmap: isFeature ? 1 : 0,
      adminReplyNote: null,
      upvoteCount: initialVoter ? 1 : 0,
      requestCount: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await this.db.insert(feedbackItems).values(record);

    if (initialVoter) {
      await this.db
        .insert(featureUpvotes)
        .values({
          id: `${id}:${initialVoter}`,
          itemId: id,
          voterKey: initialVoter,
          createdAt: nowIso,
        })
        .onConflictDoNothing({ target: featureUpvotes.id });
    }

    const inserted = await this.db
      .select()
      .from(feedbackItems)
      .where(eq(feedbackItems.id, id))
      .limit(1);

    return {
      item: rowToFeedbackInboxItem(inserted[0]),
      mergedExistingRequest: false,
    };
  }

  async getPublicRoadmapItems(
    voterKey?: string | null,
    sortBy: 'top' | 'newest' = 'top',
  ): Promise<PublicRoadmapItem[]> {
    const rows = await this.db
      .select()
      .from(feedbackItems)
      .where(
        and(eq(feedbackItems.category, 'feature_request'), eq(feedbackItems.isPublicRoadmap, 1)),
      )
      .orderBy(desc(feedbackItems.createdAt));

    const votedIds = new Set<string>();
    if (voterKey) {
      const voteRows = await this.db
        .select({ itemId: featureUpvotes.itemId })
        .from(featureUpvotes)
        .where(eq(featureUpvotes.voterKey, voterKey));
      for (const v of voteRows) votedIds.add(v.itemId);
    }

    const mapped = rows
      .map(rowToFeedbackInboxItem)
      .filter((item) => item.adminStatus !== 'archived')
      .map((item) => stripFeedbackItemForPublicRoadmap(item, votedIds.has(item.id)));

    return sortPublicRoadmapItems(mapped, sortBy);
  }

  async toggleFeatureUpvote(
    itemId: string,
    voterKey: string,
  ): Promise<{ item: PublicRoadmapItem; upvoted: boolean } | null> {
    const targetRows = await this.db
      .select()
      .from(feedbackItems)
      .where(
        and(
          eq(feedbackItems.id, itemId),
          eq(feedbackItems.category, 'feature_request'),
          eq(feedbackItems.isPublicRoadmap, 1),
        ),
      )
      .limit(1);

    if (!targetRows[0]) return null;

    const voteId = `${itemId}:${voterKey}`;
    const existingVote = await this.db
      .select({ id: featureUpvotes.id })
      .from(featureUpvotes)
      .where(eq(featureUpvotes.id, voteId))
      .limit(1);

    const nowIso = new Date().toISOString();
    let upvoted = false;
    if (existingVote[0]) {
      await this.db.delete(featureUpvotes).where(eq(featureUpvotes.id, voteId));
      upvoted = false;
    } else {
      await this.db
        .insert(featureUpvotes)
        .values({ id: voteId, itemId, voterKey, createdAt: nowIso })
        .onConflictDoNothing({ target: featureUpvotes.id });
      upvoted = true;
    }

    const remainingVotes = await this.db
      .select({ id: featureUpvotes.id })
      .from(featureUpvotes)
      .where(eq(featureUpvotes.itemId, itemId));

    const upvoteCount = remainingVotes.length;
    await this.db
      .update(feedbackItems)
      .set({ upvoteCount, updatedAt: nowIso })
      .where(eq(feedbackItems.id, itemId));

    const refreshed = await this.db
      .select()
      .from(feedbackItems)
      .where(eq(feedbackItems.id, itemId))
      .limit(1);

    const item = stripFeedbackItemForPublicRoadmap(
      rowToFeedbackInboxItem(refreshed[0] ?? targetRows[0]),
      upvoted,
    );
    return { item: { ...item, upvoteCount }, upvoted };
  }

  async getPublicStockRequestQueue(): Promise<PublicStockRequestItem[]> {
    const [requestRows, cachedStockRows] = await Promise.all([
      this.db
        .select()
        .from(feedbackItems)
        .where(eq(feedbackItems.category, 'stock_request'))
        .orderBy(desc(feedbackItems.updatedAt)),
      this.db.select({ ticker: stocks.ticker, companyName: stocks.companyName }).from(stocks),
    ]);

    const cachedByTicker = new Map<string, { companyName: string }>();
    for (const row of cachedStockRows) {
      cachedByTicker.set(row.ticker.toUpperCase(), { companyName: row.companyName });
    }

    return requestRows.map((row) => {
      const item = rowToFeedbackInboxItem(row);
      const cached = item.requestedTicker
        ? cachedByTicker.get(item.requestedTicker.toUpperCase()) ?? null
        : null;
      return stripFeedbackItemForStockQueue(item, cached);
    });
  }

  async getAdminInboxItems(filters?: {
    category?: FeedbackCategory;
    adminStatus?: FeedbackAdminStatus;
  }): Promise<FeedbackInboxItem[]> {
    const conditions = [];
    if (filters?.category) {
      conditions.push(eq(feedbackItems.category, filters.category));
    }
    if (filters?.adminStatus) {
      conditions.push(eq(feedbackItems.adminStatus, filters.adminStatus));
    }

    const rows =
      conditions.length > 0
        ? await this.db
            .select()
            .from(feedbackItems)
            .where(conditions.length === 1 ? conditions[0] : and(...conditions))
            .orderBy(desc(feedbackItems.createdAt))
        : await this.db
            .select()
            .from(feedbackItems)
            .orderBy(desc(feedbackItems.createdAt));

    return rows.map(rowToFeedbackInboxItem);
  }

  async getAdminInboxItemById(id: string): Promise<FeedbackInboxItem | null> {
    const rows = await this.db
      .select()
      .from(feedbackItems)
      .where(eq(feedbackItems.id, id))
      .limit(1);
    return rows[0] ? rowToFeedbackInboxItem(rows[0]) : null;
  }

  async getAdminInboxCounts(): Promise<{
    unreadInboxCount: number;
    pendingStockRequestCount: number;
  }> {
    const rows = await this.db
      .select({
        category: feedbackItems.category,
        adminStatus: feedbackItems.adminStatus,
      })
      .from(feedbackItems);

    let unreadInboxCount = 0;
    let pendingStockRequestCount = 0;
    for (const row of rows) {
      if (row.adminStatus === 'new') unreadInboxCount++;
      if (
        row.category === 'stock_request' &&
        (row.adminStatus === 'new' ||
          row.adminStatus === 'reviewed' ||
          row.adminStatus === 'in_progress')
      ) {
        pendingStockRequestCount++;
      }
    }
    return { unreadInboxCount, pendingStockRequestCount };
  }

  async updateAdminInboxItem(
    id: string,
    patch: {
      adminStatus?: FeedbackAdminStatus;
      roadmapStatus?: RoadmapStatus;
      isPublicRoadmap?: boolean;
      adminReplyNote?: string | null;
    },
  ): Promise<FeedbackInboxItem | null> {
    const existing = await this.getAdminInboxItemById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const nextAdminStatus = patch.adminStatus ?? existing.adminStatus;
    const nextRoadmapStatus = patch.roadmapStatus ?? existing.roadmapStatus;
    const nextIsPublic =
      patch.isPublicRoadmap !== undefined ? (patch.isPublicRoadmap ? 1 : 0) : existing.isPublicRoadmap ? 1 : 0;
    const nextNote =
      patch.adminReplyNote !== undefined
        ? patch.adminReplyNote?.trim().slice(0, 1000) || null
        : existing.adminReplyNote;

    await this.db
      .update(feedbackItems)
      .set({
        adminStatus: nextAdminStatus,
        roadmapStatus: nextRoadmapStatus,
        isPublicRoadmap: nextIsPublic,
        adminReplyNote: nextNote,
        updatedAt: nowIso,
      })
      .where(eq(feedbackItems.id, id));

    return this.getAdminInboxItemById(id);
  }

  async resolveStockRequestsForTicker(ticker: string, adminReplyNote?: string): Promise<number> {
    const cleanTicker = ticker.toUpperCase();
    const pendingRows = await this.db
      .select({ id: feedbackItems.id })
      .from(feedbackItems)
      .where(
        and(
          eq(feedbackItems.category, 'stock_request'),
          eq(feedbackItems.requestedTicker, cleanTicker),
          inArray(feedbackItems.adminStatus, ['new', 'reviewed', 'in_progress']),
        ),
      );
    if (pendingRows.length === 0) return 0;

    const nowIso = new Date().toISOString();
    await this.db
      .update(feedbackItems)
      .set({
        adminStatus: 'resolved',
        ...(adminReplyNote ? { adminReplyNote: adminReplyNote.slice(0, 1000) } : {}),
        updatedAt: nowIso,
      })
      .where(
        and(
          eq(feedbackItems.category, 'stock_request'),
          eq(feedbackItems.requestedTicker, cleanTicker),
          inArray(feedbackItems.adminStatus, ['new', 'reviewed', 'in_progress']),
        ),
      );
    return pendingRows.length;
  }

  async deleteAdminInboxItem(id: string): Promise<boolean> {
    const existing = await this.db
      .select({ id: feedbackItems.id })
      .from(feedbackItems)
      .where(eq(feedbackItems.id, id))
      .limit(1);
    if (!existing[0]) return false;

    await this.db.delete(featureUpvotes).where(eq(featureUpvotes.itemId, id));
    await this.db.delete(feedbackItems).where(eq(feedbackItems.id, id));
    return true;
  }

  // ---------------------------------------------------------------------------
  // Summary Stats
  // ---------------------------------------------------------------------------

  async getDbStats(): Promise<{
    cachedStockCount: number;
    savedListCount: number;
    guidanceCount: number;
    marketCacheCount: number;
    lastUpdatedAt: string | null;
  }> {
    const [stockRows, listRows, guidanceRows, marketRows] = await Promise.all([
      this.db.select({ fetchedAt: stocks.fetchedAt }).from(stocks),
      this.db.select({ updatedAt: peerLists.updatedAt }).from(peerLists),
      this.db.select({ updatedAt: stockGuidance.updatedAt }).from(stockGuidance),
      this.db.select({ fetchedAt: screenerMarketCache.fetchedAt }).from(screenerMarketCache),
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
}
