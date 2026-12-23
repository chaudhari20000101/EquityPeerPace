import type { ChartPaneConfig, TimeframeRange } from './charts.ts';
import type { GuidanceArchiveSnapshot, ManagementGuidance } from './guidance.ts';
import type { CompanyPeerData } from './marketData.ts';

export type PeerListVisibility = 'public' | 'private';

export interface SavedPeerList {
  id: string;
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  visibility?: PeerListVisibility;
  ownerId?: string;
  ownerName?: string;
  ownerLabel?: string;
  cloneCount?: number;
  source?: 'admin' | 'firestore' | 'local';
  pinned?: boolean;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScreenerMarketBreadcrumb {
  label: string;
  path: string;
  url: string;
}

export interface ScreenerMarketIndustry {
  path: string;
  url: string;
  name: string;
  companyCount: number | null;
  totalMarketCapCr: number | null;
  medianMarketCapCr: number | null;
  medianPe: number | null;
  salesGrowthPct: number | null;
  opmPct: number | null;
  rocePct: number | null;
  return1yPct: number | null;
}

export interface ScreenerMarketCompany {
  name: string;
  ticker: string;
  screenerPath: string;
  screenerUrl: string;
  isConsolidated: boolean;
  isBseNumericCode: boolean;
  cmp: number | null;
  pe: number | null;
  marketCapCr: number | null;
  divYieldPct: number | null;
  npQtrCr: number | null;
  qtrProfitVarPct: number | null;
  salesQtrCr: number | null;
  qtrSalesVarPct: number | null;
  rocePct: number | null;
}

export interface ScreenerMarketDirectoryResponse {
  industries: ScreenerMarketIndustry[];
  fetchedAt: string;
  fromCache?: boolean;
}

export interface ScreenerIndustryDetailResponse {
  industryPath: string;
  industryUrl: string;
  industryName: string;
  breadcrumbs: ScreenerMarketBreadcrumb[];
  companies: ScreenerMarketCompany[];
  page: number;
  totalPages: number;
  fetchedAt: string;
  fromCache?: boolean;
}

export interface EquityPeerPaceWorkspaceSnapshot {
  app: 'EquityPeerPace' | 'PeerPace';
  schemaVersion: number;
  exportedAt: string;
  activeTickers: string[];
  peers: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists?: SavedPeerList[];
}

export interface LocalCacheStatusSummary {
  cachedPeerCount: number;
  savedListCount?: number;
  lastSavedAt: string | null;
  source: 'turso' | 'sqlite' | 'indexeddb' | 'memory' | 'imported';
}

export type RefetchScope = 'fundamentals' | 'prices' | 'guidance' | 'all';

export interface UserChartSettings {
  panes: ChartPaneConfig[];
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagEnabled: boolean;
  showGuidanceOverlay: boolean;
  hasCustomizedPanes?: boolean;
}

export type FeedbackCategory =
  | 'bug_report'
  | 'feature_request'
  | 'stock_request'
  | 'guidance_correction'
  | 'general_message';

export type FeedbackAdminStatus =
  | 'new'
  | 'reviewed'
  | 'in_progress'
  | 'resolved'
  | 'archived';

export type RoadmapStatus =
  | 'under_review'
  | 'planned'
  | 'in_progress'
  | 'shipped';

export interface FeedbackDiagnostics {
  activeTickers?: string[];
  focalTicker?: string | null;
  theme?: 'light' | 'dark';
  activeSection?: string;
  peerCount?: number;
}

export interface FeedbackInboxItem {
  id: string;
  category: FeedbackCategory;
  title: string;
  description: string;
  requestedTicker: string | null;
  contactEmail: string | null;
  authorName: string | null;
  authorUid: string | null;
  diagnostics: FeedbackDiagnostics | null;
  adminStatus: FeedbackAdminStatus;
  roadmapStatus: RoadmapStatus;
  isPublicRoadmap: boolean;
  adminReplyNote: string | null;
  upvoteCount: number;
  requestCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicRoadmapItem {
  id: string;
  title: string;
  description: string;
  roadmapStatus: RoadmapStatus;
  upvoteCount: number;
  hasUpvoted: boolean;
  adminReplyNote: string | null;
  authorLabel: string;
  createdAt: string;
  updatedAt: string;
}

export type PublicStockQueueStatus = 'pending' | 'fetched' | 'declined';

export interface PublicStockRequestItem {
  id: string;
  ticker: string;
  title: string;
  note: string | null;
  status: PublicStockQueueStatus;
  requestCount: number;
  isCachedInDb: boolean;
  companyName: string | null;
  adminReplyNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuthStatus {
  authenticated: boolean;
  authMethod?: 'firebase_google' | 'passcode' | 'none';
  adminEmail?: string;
  mode: 'env_passcode' | 'claimed' | 'needs_bootstrap';
  driver: 'turso' | 'local_sqlite';
  cachedStockCount: number;
  savedListCount: number;
  guidanceCount: number;
  marketCacheCount: number;
  unreadInboxCount?: number;
  pendingStockRequestCount?: number;
}

export interface WorkspaceBootstrapResponse {
  driver: 'turso' | 'local_sqlite';
  peersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  guidanceTickers?: string[];
  savedPeerLists: SavedPeerList[];
  chartSettings: UserChartSettings | null;
  adminStatus: AdminAuthStatus;
  lastUpdatedAt: string | null;
}

export interface StockRefetchResponse {
  ticker: string;
  scope: RefetchScope;
  peer?: CompanyPeerData;
  guidance?: ManagementGuidance;
  archivedSnapshot?: GuidanceArchiveSnapshot | null;
  warning?: string;
  skippedCooldown?: boolean;
  fetchedAt: string;
}
