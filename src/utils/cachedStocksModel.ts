import type {
  CompanyPeerData,
  ManagementGuidance,
  SavedPeerList,
} from '../types/financial.ts';

export type CachedStockSortColumn =
  | 'stock'
  | 'basicIndustry'
  | 'peerGroup'
  | 'cmp'
  | 'marketCapCr'
  | 'latestQuarter'
  | 'guidance'
  | 'fetchedAt';

export type CachedStockSortDirection = 'asc' | 'desc';

export interface CachedStockSortState {
  column: CachedStockSortColumn;
  direction: CachedStockSortDirection;
}

export type CachedStockGuidanceFilter = 'all' | 'has' | 'none' | '3plus' | '5plus';

export type CachedStockFetchedFilter = 'all' | '24h' | '7d' | '30d' | 'older';

export type CachedStockPickedFilter = 'all' | 'picked' | 'unpicked';

export interface CachedStockColumnFilters {
  globalSearch: string;
  picked: CachedStockPickedFilter;
  stock: string;
  basicIndustry: string;
  peerGroup: string;
  cmpMin: string;
  cmpMax: string;
  marketCapMin: string;
  marketCapMax: string;
  latestQuarter: string;
  guidance: CachedStockGuidanceFilter;
  fetchedRange: CachedStockFetchedFilter;
}

export const DEFAULT_CACHED_STOCK_FILTERS: CachedStockColumnFilters = {
  globalSearch: '',
  picked: 'all',
  stock: '',
  basicIndustry: '',
  peerGroup: '',
  cmpMin: '',
  cmpMax: '',
  marketCapMin: '',
  marketCapMax: '',
  latestQuarter: '',
  guidance: 'all',
  fetchedRange: 'all',
};

export const DEFAULT_CACHED_STOCK_SORT: CachedStockSortState = {
  column: 'fetchedAt',
  direction: 'desc',
};

export interface CachedStockRow {
  peer: CompanyPeerData;
  ticker: string;
  companyName: string;
  basicIndustries: string[];
  basicIndustry: string;
  peerGroups: string[];
  peerGroup: string;
  cmp: number | null;
  marketCapCr: number | null;
  latestQuarterLabel: string;
  latestQuarterTimestamp: number | null;
  guidanceCount: number;
  fetchedAt: string;
  fetchedAtTimestamp: number | null;
}

export interface CachedStockFacets {
  basicIndustries: string[];
  peerGroups: string[];
  latestQuarters: string[];
}

export interface CachedStocksQueryResult {
  totalCount: number;
  filteredCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  filteredRows: CachedStockRow[];
  pageRows: CachedStockRow[];
  facets: CachedStockFacets;
  activeFilterCount: number;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/**
 * Parses a Screener quarter label such as "Dec 2025" or "Mar 2026" into a UTC month-end timestamp
 * so chronological sorting works reliably across months and years.
 */
export function parseQuarterLabelTimestamp(label: string): number | null {
  const trimmed = label.trim();
  if (!trimmed || trimmed === '—' || trimmed.toUpperCase() === 'TTM') return null;
  const match = trimmed.match(/^([A-Za-z]{3})\s+(\d{4})(?:\s*\([^)]*\))?$/);
  if (!match) return null;
  const monthIdx = MONTH_INDEX[match[1].toLowerCase()];
  const year = Number.parseInt(match[2], 10);
  if (monthIdx === undefined || !Number.isFinite(year)) return null;
  return Date.UTC(year, monthIdx + 1, 0);
}

export function getLatestQuarterLabel(peer: CompanyPeerData): string {
  const cols = peer.screener?.quarters?.columns ?? [];
  return cols.length > 0 ? cols[cols.length - 1] : '—';
}

function addUniqueCaseInsensitive(target: string[], raw: string | undefined | null): void {
  const value = (raw ?? '').trim();
  if (!value) return;
  const lower = value.toLowerCase();
  if (!target.some((item) => item.toLowerCase() === lower)) {
    target.push(value);
  }
}

/**
 * Enriches every cached stock with its Basic Industry and Peer Group memberships derived from
 * saved/public peer lists (and Screener.in company basicIndustry fallback when available).
 */
export function buildCachedStockRows(
  cachedPeersByTicker: Record<string, CompanyPeerData>,
  guidanceByTicker: Record<string, ManagementGuidance>,
  savedPeerLists: SavedPeerList[],
  publicPeerLists: SavedPeerList[] = [],
): CachedStockRow[] {
  const membershipByTicker = new Map<
    string,
    { peerGroups: string[]; basicIndustries: string[] }
  >();

  const seenListIds = new Set<string>();
  const combinedLists: SavedPeerList[] = [];
  for (const list of [...savedPeerLists, ...publicPeerLists]) {
    if (seenListIds.has(list.id)) continue;
    seenListIds.add(list.id);
    combinedLists.push(list);
  }

  for (const list of combinedLists) {
    const industryLabel = (list.sectorTag || list.sourceIndustryName || '').trim();
    const groupName = (list.name || '').trim();
    for (const rawTicker of list.tickers) {
      const ticker = rawTicker.trim().toUpperCase();
      if (!ticker) continue;
      let bucket = membershipByTicker.get(ticker);
      if (!bucket) {
        bucket = { peerGroups: [], basicIndustries: [] };
        membershipByTicker.set(ticker, bucket);
      }
      addUniqueCaseInsensitive(bucket.peerGroups, groupName);
      addUniqueCaseInsensitive(bucket.basicIndustries, industryLabel);
    }
  }

  return Object.values(cachedPeersByTicker).map((peer) => {
    const key = peer.ticker.trim().toUpperCase();
    const membership = membershipByTicker.get(key);
    const peerGroups = membership ? [...membership.peerGroups] : [];
    const basicIndustries = membership ? [...membership.basicIndustries] : [];

    if (basicIndustries.length === 0 && peer.screener?.basicIndustry) {
      addUniqueCaseInsensitive(basicIndustries, peer.screener.basicIndustry);
    }

    const latestQuarterLabel = getLatestQuarterLabel(peer);
    const latestQuarterTimestamp = parseQuarterLabelTimestamp(latestQuarterLabel);
    const parsedFetchedMs = peer.fetchedAt ? Date.parse(peer.fetchedAt) : Number.NaN;
    const fetchedAtTimestamp = Number.isFinite(parsedFetchedMs) ? parsedFetchedMs : null;

    return {
      peer,
      ticker: peer.ticker,
      companyName: peer.companyName,
      basicIndustries,
      basicIndustry: basicIndustries.join(', '),
      peerGroups,
      peerGroup: peerGroups.join(', '),
      cmp:
        typeof peer.latestPrice === 'number' && Number.isFinite(peer.latestPrice)
          ? peer.latestPrice
          : null,
      marketCapCr:
        typeof peer.screener?.topRatios?.marketCapCr === 'number' &&
        Number.isFinite(peer.screener.topRatios.marketCapCr)
          ? peer.screener.topRatios.marketCapCr
          : null,
      latestQuarterLabel,
      latestQuarterTimestamp,
      guidanceCount: guidanceByTicker[peer.ticker]?.entries?.length ?? 0,
      fetchedAt: peer.fetchedAt || '',
      fetchedAtTimestamp,
    };
  });
}
