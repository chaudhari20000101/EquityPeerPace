import type { PeerMatrixTab } from '../components/PeerComparisonMatrix.tsx';
import type { TimeframeRange } from '../types/financial.ts';

export const VALID_PEER_MATRIX_TABS: readonly PeerMatrixTab[] = [
  'metrics',
  'radar_matrix',
  'scatter',
  'scenarios',
  'relative',
  'cash_wc',
  'thesis',
  'correlation',
];

export type DeepLinkView = 'notes' | 'screener';
export type ScreenerUrlMode = 'guidance' | 'fundamentals';

export interface ParsedStudyUrlParams {
  tickers: string[];
  tab: PeerMatrixTab | null;
  focal: string | null;
  view: DeepLinkView | null;
  timeframe: TimeframeRange | null;
  fairComparison: boolean | null;
  multiYAxis: boolean | null;
  reportingLagEnabled: boolean | null;
  screenerMode: ScreenerUrlMode | null;
}

export interface StudyUrlSyncState {
  isLauncherOpen: boolean;
  isNotesHubOpen: boolean;
  isScreenerOpen: boolean;
  tickers: string[];
  focalTicker: string | null;
  activePeerMatrixTab: PeerMatrixTab;
  timeframe?: TimeframeRange;
  fairComparison?: boolean;
  multiYAxis?: boolean;
  reportingLagEnabled?: boolean;
  screenerMode?: ScreenerUrlMode;
}

const VALID_TAB_SET = new Set<string>(VALID_PEER_MATRIX_TABS);
const VALID_TIMEFRAME_SET = new Set<string>(['1y', '3y', '5y']);
const MAX_URL_TICKERS = 24;

let cachedInitialUrlParams: ParsedStudyUrlParams | null = null;

export function getInitialStudyUrlParams(): ParsedStudyUrlParams {
  if (cachedInitialUrlParams) return cachedInitialUrlParams;
  if (typeof window === 'undefined') {
    return {
      tickers: [],
      tab: null,
      focal: null,
      view: null,
      timeframe: null,
      fairComparison: null,
      multiYAxis: null,
      reportingLagEnabled: null,
      screenerMode: null,
    };
  }
  cachedInitialUrlParams = parseStudyUrlParams(window.location.search);
  return cachedInitialUrlParams;
}

export function sanitizeUrlTicker(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toUpperCase();
  if (!/^[A-Z0-9&._-]{1,24}$/.test(normalized)) return null;
  return normalized;
}

function parseUrlFlag(params: URLSearchParams, keys: string[]): boolean | null {
  for (const key of keys) {
    for (const [paramKey, rawVal] of params.entries()) {
      if (paramKey.toLowerCase() !== key) continue;
      const v = rawVal.trim().toLowerCase();
      if (v === '1' || v === 'true') return true;
      if (v === '0' || v === 'false') return false;
    }
  }
  return null;
}

export function parseStudyUrlParams(search: string): ParsedStudyUrlParams {
  const query = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(query);

  const rawView = params.get('view')?.trim().toLowerCase() ?? null;
  const view: DeepLinkView | null =
    rawView === 'notes' || rawView === 'screener' ? rawView : null;

  const tickers: string[] = [];
  const seen = new Set<string>();
  for (const chunk of params.getAll('tickers')) {
    for (const part of chunk.split(',')) {
      const cleaned = sanitizeUrlTicker(part);
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      tickers.push(cleaned);
      if (tickers.length >= MAX_URL_TICKERS) break;
    }
    if (tickers.length >= MAX_URL_TICKERS) break;
  }

  const rawTab = params.get('tab')?.trim().toLowerCase() ?? null;
  const tab: PeerMatrixTab | null =
    rawTab && VALID_TAB_SET.has(rawTab) ? (rawTab as PeerMatrixTab) : null;

  const parsedFocal = sanitizeUrlTicker(params.get('focal'));
  const focal =
    parsedFocal && (tickers.length === 0 || seen.has(parsedFocal)) ? parsedFocal : null;

  const rawTf = params.get('tf')?.trim().toLowerCase() ?? null;
  const timeframe: TimeframeRange | null =
    rawTf && VALID_TIMEFRAME_SET.has(rawTf) ? (rawTf as TimeframeRange) : null;

  const fairComparison = parseUrlFlag(params, ['fair']);
  const multiYAxis = parseUrlFlag(params, ['multiy']);
  const reportingLagEnabled = parseUrlFlag(params, ['lag']);

  const rawScreener = params.get('screener')?.trim().toLowerCase() ?? null;
  const screenerMode: ScreenerUrlMode | null =
    rawScreener === 'guidance' || rawScreener === 'fundamentals' ? rawScreener : null;

  return {
    tickers,
    tab,
    focal,
    view,
    timeframe,
    fairComparison,
    multiYAxis,
    reportingLagEnabled,
    screenerMode,
  };
}

export function buildStudyUrlSearch(state: StudyUrlSyncState): string {
  if (state.isNotesHubOpen) return '?view=notes';
  if (state.isScreenerOpen) {
    return state.screenerMode === 'fundamentals'
      ? '?view=screener&screener=fundamentals'
      : '?view=screener';
  }
  if (state.isLauncherOpen || state.tickers.length === 0) return '';

  const sanitizedTickers = state.tickers
    .map((t) => sanitizeUrlTicker(t))
    .filter((t): t is string => Boolean(t));
  if (sanitizedTickers.length === 0) return '';

  const params = new URLSearchParams();
  params.set('tickers', sanitizedTickers.join(','));

  if (state.activePeerMatrixTab !== 'metrics') {
    params.set('tab', state.activePeerMatrixTab);
  }

  const cleanFocal = sanitizeUrlTicker(state.focalTicker);
  if (cleanFocal && sanitizedTickers.includes(cleanFocal) && cleanFocal !== sanitizedTickers[0]) {
    params.set('focal', cleanFocal);
  }

  if (state.timeframe && state.timeframe !== '3y') {
    params.set('tf', state.timeframe);
  }
  if (state.fairComparison === false) {
    params.set('fair', '0');
  }
  if (state.multiYAxis === true && state.fairComparison !== true) {
    params.set('multiy', '1');
  }
  if (state.reportingLagEnabled === false) {
    params.set('lag', '0');
  }

  return `?${params.toString().replace(/%2C/gi, ',')}`;
}

export function buildShareableStudyUrl(href: string, state: StudyUrlSyncState): string {
  const search = buildStudyUrlSearch(state);
  try {
    const parsed = new URL(href);
    return `${parsed.origin}${parsed.pathname}${search}`;
  } catch {
    return `${href.split(/[?#]/)[0] ?? '/'}${search}`;
  }
}
