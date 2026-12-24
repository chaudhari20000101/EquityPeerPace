import type { PeerMatrixTab } from '../components/PeerComparisonMatrix.tsx';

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

export interface ParsedStudyUrlParams {
  tickers: string[];
  tab: PeerMatrixTab | null;
  focal: string | null;
  view: DeepLinkView | null;
}

export interface StudyUrlSyncState {
  isLauncherOpen: boolean;
  isNotesHubOpen: boolean;
  isScreenerOpen: boolean;
  tickers: string[];
  focalTicker: string | null;
  activePeerMatrixTab: PeerMatrixTab;
}

const VALID_TAB_SET = new Set<string>(VALID_PEER_MATRIX_TABS);
const MAX_URL_TICKERS = 24;

export function sanitizeUrlTicker(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().toUpperCase();
  if (!/^[A-Z0-9&._-]{1,24}$/.test(normalized)) return null;
  return normalized;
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

  return { tickers, tab, focal, view };
}

export function buildStudyUrlSearch(state: StudyUrlSyncState): string {
  if (state.isNotesHubOpen) return '?view=notes';
  if (state.isScreenerOpen) return '?view=screener';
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
