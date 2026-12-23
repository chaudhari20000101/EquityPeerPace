export interface WeeklyPricePoint {
  date: string; // Canonical ISO week date YYYY-MM-DD
  timestamp: number; // Unix ms
  close: number; // Split-adjusted weekly close (INR)
}

export interface FinancialRow {
  label: string;
  values: (number | null)[];
  rawValues: string[];
  isStrong: boolean;
  isPercent: boolean;
}

export interface FinancialTable {
  columns: string[];
  rows: FinancialRow[];
}

export interface ScreenerTopRatios {
  marketCapCr: number | null;
  currentPrice: number | null;
  high52W: number | null;
  low52W: number | null;
  stockPE: number | null;
  bookValue: number | null;
  dividendYieldPct: number | null;
  rocePct: number | null;
  roePct: number | null;
  faceValue: number | null;
}

export interface ScreenerData {
  ticker: string;
  companyName: string;
  sourceType: 'consolidated' | 'standalone';
  screenerUrl: string;
  basicIndustry?: string;
  topRatios: ScreenerTopRatios;
  quarters: FinancialTable;
  profitLoss: FinancialTable;
  balanceSheet: FinancialTable;
  cashFlow: FinancialTable;
  ratios: FinancialTable;
  shareholdingQuarterly: FinancialTable;
}

export type PriceDataSource = 'yahoo' | 'moneycontrol' | 'groww' | 'csv' | 'unavailable';

export interface CompanyPeerData {
  ticker: string;
  yahooSymbol: string;
  companyName: string;
  latestPrice: number | null;
  dayChangePct: number | null;
  currency: string;
  weeklyPrices: WeeklyPricePoint[];
  screener: ScreenerData;
  fetchedAt: string;
  fundamentalsFetchedAt?: string | null;
  pricesFetchedAt?: string | null;
  lastFetchError?: string | null;
  lastFetchAttemptAt?: string | null;
  dataSource?: 'live' | 'screener_html';
  priceHistoryStatus?: 'live' | 'unavailable';
  priceSource?: PriceDataSource;
  sourceNote?: string;
  /** True when loaded from lightweight workspace bootstrap index before on-demand full hydration. */
  isSummaryOnly?: boolean;
}

export interface PeerFetchError {
  ticker: string;
  message: string;
  rateLimited?: boolean;
}

export interface PeersApiResponse {
  peers: CompanyPeerData[];
  errors: PeerFetchError[];
  fetchedAt: string;
}

export interface SinglePeerApiResponse {
  peer: CompanyPeerData;
  fromCache: boolean;
  warning?: string;
  fetchedAt: string;
}

export interface ImportScreenerHtmlFilePayload {
  fileName: string;
  ticker?: string;
  html: string;
}

export interface ImportScreenerHtmlResponse {
  peers: CompanyPeerData[];
  warnings: string[];
  errors: PeerFetchError[];
  fetchedAt: string;
}

export interface ImportPriceCsvResponse {
  ticker: string;
  weeklyPrices: WeeklyPricePoint[];
  latestPrice: number | null;
  priceSource: 'csv';
  dateRangeLabel: string;
  rowCount: number;
  fetchedAt: string;
}

export type PeerQueueItemStatus =
  | 'pending'
  | 'fetching'
  | 'done'
  | 'cached'
  | 'failed'
  | 'cancelled';

export interface PeerFetchProgressState {
  active: boolean;
  total: number;
  completed: number;
  currentTicker: string | null;
  phase: 'fetching' | 'pacing' | 'idle';
  pacingRemainingMs: number;
  statusMessage: string;
  tickers: string[];
  itemStatus: Record<string, PeerQueueItemStatus>;
  listId?: string | null;
  listName?: string | null;
}
