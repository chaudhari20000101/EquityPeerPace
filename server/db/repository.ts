import type {
  CompanyPeerData,
  FeedbackAdminStatus,
  FeedbackCategory,
  FeedbackInboxItem,
  GuidanceArchiveSnapshot,
  ManagementGuidance,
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
import type { ValidatedFeedbackSubmission } from '../../src/utils/feedback.ts';
import type { AppDatabase } from './index.ts';
import * as stockMarketRepo from './repo/stockAndMarketRepo.ts';
import * as guidanceRepo from './repo/guidanceRepo.ts';
import * as feedbackRepo from './repo/feedbackRepo.ts';
import * as metaRepo from './repo/workspaceMetaRepo.ts';

/**
 * Unified workspace repository delegating domain queries to focused modules under `./repo/`.
 */
export class WorkspaceRepository {
  private readonly db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  getStock(ticker: string): Promise<CompanyPeerData | null> {
    return stockMarketRepo.getStock(this.db, ticker);
  }

  getStocksByTickers(tickers: string[]): Promise<Record<string, CompanyPeerData>> {
    return stockMarketRepo.getStocksByTickers(this.db, tickers);
  }

  getAllStockSummaries(): Promise<Record<string, CompanyPeerData>> {
    return stockMarketRepo.getAllStockSummaries(this.db);
  }

  getAllStocks(): Promise<Record<string, CompanyPeerData>> {
    return stockMarketRepo.getAllStocks(this.db);
  }

  upsertStock(peer: CompanyPeerData): Promise<CompanyPeerData> {
    return stockMarketRepo.upsertStock(this.db, peer);
  }

  updateStockFundamentals(
    ticker: string,
    screener: ScreenerData,
    options?: {
      dataSource?: 'live' | 'screener_html';
      sourceNote?: string;
      fetchedAt?: string;
    },
  ): Promise<CompanyPeerData> {
    return stockMarketRepo.updateStockFundamentals(this.db, ticker, screener, options);
  }

  updateStockPrices(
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
    return stockMarketRepo.updateStockPrices(this.db, ticker, prices);
  }

  recordStockFetchError(ticker: string, errorMessage: string): Promise<void> {
    return stockMarketRepo.recordStockFetchError(this.db, ticker, errorMessage);
  }

  getGuidance(ticker: string): Promise<ManagementGuidance | null> {
    return guidanceRepo.getGuidance(this.db, ticker);
  }

  getAllGuidance(): Promise<Record<string, ManagementGuidance>> {
    return guidanceRepo.getAllGuidance(this.db);
  }

  listGuidanceTickers(): Promise<string[]> {
    return guidanceRepo.listGuidanceTickers(this.db);
  }

  getGuidanceByTickers(tickers: string[]): Promise<Record<string, ManagementGuidance>> {
    return guidanceRepo.getGuidanceByTickers(this.db, tickers);
  }

  saveGuidance(guidance: ManagementGuidance): Promise<ManagementGuidance> {
    return guidanceRepo.saveGuidance(this.db, guidance);
  }

  replaceAiGuidanceWithArchive(
    ticker: string,
    incomingAi: ManagementGuidance,
  ): Promise<{
    guidance: ManagementGuidance;
    archivedSnapshot: GuidanceArchiveSnapshot | null;
  }> {
    return guidanceRepo.replaceAiGuidanceWithArchive(this.db, ticker, incomingAi);
  }

  listGuidanceSnapshots(ticker: string): Promise<GuidanceArchiveSnapshot[]> {
    return guidanceRepo.listGuidanceSnapshots(this.db, ticker);
  }

  restoreGuidanceSnapshotById(
    ticker: string,
    snapshotId: string,
  ): Promise<ManagementGuidance | null> {
    return guidanceRepo.restoreGuidanceSnapshotById(this.db, ticker, snapshotId);
  }

  getMarketDirectory(): Promise<ScreenerMarketDirectoryResponse | null> {
    return stockMarketRepo.getMarketDirectory(this.db);
  }

  saveMarketDirectory(payload: ScreenerMarketDirectoryResponse): Promise<void> {
    return stockMarketRepo.saveMarketDirectory(this.db, payload);
  }

  getMarketIndustry(cacheKey: string): Promise<ScreenerIndustryDetailResponse | null> {
    return stockMarketRepo.getMarketIndustry(this.db, cacheKey);
  }

  saveMarketIndustry(cacheKey: string, payload: ScreenerIndustryDetailResponse): Promise<void> {
    return stockMarketRepo.saveMarketIndustry(this.db, cacheKey, payload);
  }

  getAllPeerLists(): Promise<SavedPeerList[]> {
    return metaRepo.getAllPeerLists(this.db);
  }

  upsertPeerList(
    input: Partial<SavedPeerList>,
    owner?: { ownerId?: string | null; ownerLabel?: string },
  ): Promise<SavedPeerList | null> {
    return metaRepo.upsertPeerList(this.db, input, owner);
  }

  deletePeerList(id: string): Promise<boolean> {
    return metaRepo.deletePeerList(this.db, id);
  }

  getChartSettings(userId = 'default'): Promise<UserChartSettings | null> {
    return metaRepo.getChartSettings(this.db, userId);
  }

  saveChartSettings(settings: UserChartSettings, userId = 'default'): Promise<UserChartSettings> {
    return metaRepo.saveChartSettings(this.db, settings, userId);
  }

  getConfigValue(key: string): Promise<string | null> {
    return metaRepo.getConfigValue(this.db, key);
  }

  insertConfigIfAbsent(key: string, value: string): Promise<boolean> {
    return metaRepo.insertConfigIfAbsent(this.db, key, value);
  }

  createFeedbackItem(
    submission: ValidatedFeedbackSubmission,
    options?: {
      authorName?: string | null;
      authorUid?: string | null;
      voterKey?: string | null;
    },
  ): Promise<{ item: FeedbackInboxItem; mergedExistingRequest: boolean }> {
    return feedbackRepo.createFeedbackItem(this.db, submission, options);
  }

  getPublicRoadmapItems(
    voterKey?: string | null,
    sortBy: 'top' | 'newest' = 'top',
  ): Promise<PublicRoadmapItem[]> {
    return feedbackRepo.getPublicRoadmapItems(this.db, voterKey, sortBy);
  }

  toggleFeatureUpvote(
    itemId: string,
    voterKey: string,
  ): Promise<{ item: PublicRoadmapItem; upvoted: boolean } | null> {
    return feedbackRepo.toggleFeatureUpvote(this.db, itemId, voterKey);
  }

  getPublicStockRequestQueue(): Promise<PublicStockRequestItem[]> {
    return feedbackRepo.getPublicStockRequestQueue(this.db);
  }

  getAdminInboxItems(filters?: {
    category?: FeedbackCategory;
    adminStatus?: FeedbackAdminStatus;
  }): Promise<FeedbackInboxItem[]> {
    return feedbackRepo.getAdminInboxItems(this.db, filters);
  }

  getAdminInboxItemById(id: string): Promise<FeedbackInboxItem | null> {
    return feedbackRepo.getAdminInboxItemById(this.db, id);
  }

  getAdminInboxCounts(): Promise<{
    unreadInboxCount: number;
    pendingStockRequestCount: number;
  }> {
    return feedbackRepo.getAdminInboxCounts(this.db);
  }

  updateAdminInboxItem(
    id: string,
    patch: {
      adminStatus?: FeedbackAdminStatus;
      roadmapStatus?: RoadmapStatus;
      isPublicRoadmap?: boolean;
      adminReplyNote?: string | null;
    },
  ): Promise<FeedbackInboxItem | null> {
    return feedbackRepo.updateAdminInboxItem(this.db, id, patch);
  }

  resolveStockRequestsForTicker(ticker: string, adminReplyNote?: string): Promise<number> {
    return feedbackRepo.resolveStockRequestsForTicker(this.db, ticker, adminReplyNote);
  }

  deleteAdminInboxItem(id: string): Promise<boolean> {
    return feedbackRepo.deleteAdminInboxItem(this.db, id);
  }

  getDbStats(): Promise<{
    cachedStockCount: number;
    savedListCount: number;
    guidanceCount: number;
    marketCacheCount: number;
    lastUpdatedAt: string | null;
  }> {
    return metaRepo.getDbStats(this.db);
  }
}
