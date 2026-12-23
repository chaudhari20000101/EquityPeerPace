import type {
  CompanyPeerData,
  FeedbackDiagnostics,
  FeedbackInboxItem,
  GuidanceArchiveSnapshot,
  PriceDataSource,
  SavedPeerList,
  ScreenerData,
  WeeklyPricePoint,
} from '../../../src/types/financial.ts';
import {
  isValidFeedbackAdminStatus,
  isValidFeedbackCategory,
  isValidRoadmapStatus,
} from '../../../src/utils/feedback.ts';
import {
  feedbackItems,
  guidanceSnapshots,
  peerLists,
  stocks,
} from '../schema.ts';

export const MAX_SNAPSHOTS_PER_TICKER = 5;

export function rowToCompanyPeerData(row: typeof stocks.$inferSelect): CompanyPeerData {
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

export function rowToSavedPeerList(row: typeof peerLists.$inferSelect): SavedPeerList {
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

export function rowToGuidanceSnapshot(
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

export function rowToFeedbackInboxItem(row: typeof feedbackItems.$inferSelect): FeedbackInboxItem {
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
