import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { computePeerForwardValuation } from './guidance.ts';
import {
  computePeerRadarMetrics,
  computeTrailingEvEbitda,
  getLatestTtmBaseline,
} from './valuation.ts';

export const PEER_MATRIX_CSV_HEADERS = [
  'Ticker',
  'Company Name',
  'Source Type',
  'Market Cap (Cr)',
  'CMP (INR)',
  '52W High (INR)',
  '52W Low (INR)',
  'P/E (x)',
  'EV/EBITDA (x)',
  'Forward Horizon',
  'Forward P/E (x)',
  'Forward EV/EBITDA (x)',
  'Book Value (INR)',
  'Dividend Yield (%)',
  'TTM Sales (Cr)',
  'TTM Operating Profit (Cr)',
  'TTM OPM (%)',
  'TTM Net Profit (Cr)',
  'TTM EPS (INR)',
  'ROCE (%)',
  'ROE (%)',
  'Revenue Growth YoY (%)',
  'Net Profit Margin (%)',
  'EPS Growth YoY (%)',
  'Guided Sales Low (%)',
  'Guided Sales Mid (%)',
  'Guided Sales High (%)',
  'Guidance Direction',
  'Guidance Met / Evaluated',
  'Guidance Hit Rate (%)',
  'Management Style',
  'Last Fetched',
] as const;

export type PeerMatrixCsvCellValue = string | number | null | undefined;

function roundNumber(val: number | null | undefined, decimals = 2): number | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

/**
 * Escapes a single CSV cell per RFC 4180 while neutralizing spreadsheet formula injection
 * for untrusted text strings (preserving genuine signed numeric values as raw numbers).
 */
export function escapeCsvCell(value: PeerMatrixCsvCellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildPeerMatrixCsvRows(
  peers: CompanyPeerData[],
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>,
  guidanceByTicker: Record<string, ManagementGuidance> = {},
): PeerMatrixCsvCellValue[][] {
  const radar = computePeerRadarMetrics(peers);
  const radarByTicker = new Map(radar.peerMetrics.map((m) => [m.ticker, m]));

  return peers.map((peer) => {
    const baseline = getLatestTtmBaseline(peer);
    const r = peer.screener.topRatios;
    const cred = credibilityByTicker[peer.ticker];
    const guid = guidanceByTicker[peer.ticker] ?? null;
    const fwd = guid
      ? computePeerForwardValuation(peer, guid)
      : {
          horizonLabel: null,
          forwardPe: null,
          forwardEvEbitda: null,
          trailingEvEbitda: computeTrailingEvEbitda(peer),
        };
    const radarMetrics = radarByTicker.get(peer.ticker);

    const salesRange = cred?.latestSalesGrowthRange ?? null;
    const metCount = (cred?.beatCount ?? 0) + (cred?.inRangeCount ?? 0);
    const evaluatedCount = cred?.evaluatedCount ?? 0;
    const metSummary = evaluatedCount > 0 ? `${metCount}/${evaluatedCount}` : '';
    const managementStyle =
      cred && cred.managementStyle !== 'Unrated' ? cred.managementStyle : '';
    const fetchedDate =
      typeof peer.fetchedAt === 'string' && peer.fetchedAt.length >= 10
        ? peer.fetchedAt.slice(0, 10)
        : '';

    return [
      peer.ticker,
      peer.companyName,
      peer.screener.sourceType,
      roundNumber(r.marketCapCr, 2),
      roundNumber(peer.latestPrice ?? r.currentPrice, 2),
      roundNumber(r.high52W, 2),
      roundNumber(r.low52W, 2),
      roundNumber(r.stockPE, 2),
      roundNumber(fwd.trailingEvEbitda, 2),
      fwd.horizonLabel ?? '',
      roundNumber(fwd.forwardPe?.mid, 2),
      roundNumber(fwd.forwardEvEbitda?.mid, 2),
      roundNumber(r.bookValue, 2),
      roundNumber(r.dividendYieldPct, 2),
      roundNumber(baseline.sales, 2),
      roundNumber(baseline.operatingProfit, 2),
      roundNumber(baseline.opmPct, 2),
      roundNumber(baseline.netProfit, 2),
      roundNumber(baseline.eps, 2),
      roundNumber(r.rocePct, 2),
      roundNumber(r.roePct, 2),
      roundNumber(radarMetrics?.revenue_growth, 2),
      roundNumber(radarMetrics?.net_profit_margin, 2),
      roundNumber(radarMetrics?.eps_growth, 2),
      roundNumber(salesRange?.low, 2),
      roundNumber(salesRange?.mid, 2),
      roundNumber(salesRange?.high, 2),
      cred?.latestSalesDirection ?? '',
      metSummary,
      roundNumber(cred?.hitRatePct, 1),
      managementStyle,
      fetchedDate,
    ];
  });
}

export function generatePeerMatrixCsv(
  peers: CompanyPeerData[],
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>,
  options?: { includeBom?: boolean; guidanceByTicker?: Record<string, ManagementGuidance> },
): string {
  const includeBom = options?.includeBom !== false;
  const headerLine = PEER_MATRIX_CSV_HEADERS.map((h) => escapeCsvCell(h)).join(',');
  const dataLines = buildPeerMatrixCsvRows(
    peers,
    credibilityByTicker,
    options?.guidanceByTicker ?? {},
  ).map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  const csvBody = [headerLine, ...dataLines].join('\r\n');
  return includeBom ? `\uFEFF${csvBody}` : csvBody;
}

export function getPeerMatrixCsvFilename(
  tickers: string[],
  exportedAtIso: string = new Date().toISOString(),
): string {
  const dateStamp = exportedAtIso.slice(0, 10).replace(/[^0-9-]/g, '') || 'export';
  const cleanTickers = tickers
    .map((t) => t.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ''))
    .filter(Boolean);

  if (cleanTickers.length === 0) {
    return `equitypeerpace-peer-matrix-${dateStamp}.csv`;
  }

  const head = cleanTickers.slice(0, 4).join('-');
  const suffix = cleanTickers.length > 4 ? `-plus${cleanTickers.length - 4}` : '';
  return `equitypeerpace-peer-matrix-${head}${suffix}-${dateStamp}.csv`;
}

export function triggerCsvDownload(csvText: string, filename: string): void {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
