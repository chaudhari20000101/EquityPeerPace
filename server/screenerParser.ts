import { load } from 'cheerio';
import type { ScreenerData } from '../src/types/financial.ts';
import {
  detectScreenerHtmlMetadata,
  extractFirstLevelTable,
  extractScreenerBasicIndustry,
  extractTopRatios,
  parseScreenerNumber,
  parseScreenerPeriodToDate,
  sanitizeTicker,
  type DetectedScreenerHtmlMeta,
} from './screener/screenerTableParser.ts';

export {
  detectScreenerHtmlMetadata,
  parseScreenerNumber,
  parseScreenerPeriodToDate,
  sanitizeTicker,
  type DetectedScreenerHtmlMeta,
};

/**
 * Parses a Screener.in company HTML page extracting strictly 1st-level line items
 * across the 6 requested sections (Shareholding Pattern strictly Quarterly only).
 */
export function parseScreenerHtml(
  html: string,
  ticker: string,
  sourceType: 'consolidated' | 'standalone',
): ScreenerData {
  const $ = load(html);

  const companyName =
    $('h1').first().text().replace(/\s+/g, ' ').trim() || ticker;
  const basicIndustry = extractScreenerBasicIndustry($);

  const topRatios = extractTopRatios($);
  const quarters = extractFirstLevelTable($, $('#quarters table.data-table').first(), 'quarters');
  const profitLoss = extractFirstLevelTable(
    $,
    $('#profit-loss table.data-table').first(),
    'profit-loss',
  );
  const balanceSheet = extractFirstLevelTable(
    $,
    $('#balance-sheet table.data-table').first(),
    'balance-sheet',
  );
  const cashFlow = extractFirstLevelTable(
    $,
    $('#cash-flow table.data-table').first(),
    'cash-flow',
  );
  const ratios = extractFirstLevelTable($, $('#ratios table.data-table').first(), 'ratios');

  // Shareholding Pattern: strictly Quarterly only (#quarterly-shp)
  const quarterlyShpTable = $('#quarterly-shp table.data-table').length
    ? $('#quarterly-shp table.data-table').first()
    : $('#shareholding table.data-table').first();
  const shareholdingQuarterly = extractFirstLevelTable(
    $,
    quarterlyShpTable,
    'shareholding-quarterly',
  );

  const screenerUrl =
    sourceType === 'consolidated'
      ? `https://www.screener.in/company/${encodeURIComponent(ticker)}/consolidated/`
      : `https://www.screener.in/company/${encodeURIComponent(ticker)}/`;

  return {
    ticker,
    companyName,
    sourceType,
    screenerUrl,
    ...(basicIndustry ? { basicIndustry } : {}),
    topRatios,
    quarters,
    profitLoss,
    balanceSheet,
    cashFlow,
    ratios,
    shareholdingQuarterly,
  };
}

const MAX_UPLOADED_HTML_BYTES = 5 * 1024 * 1024; // 5 MB safety cap per saved Screener page
const SCREENER_FALLBACK_PAUSE_MS = 500;
const SCREENER_MAX_RETRIES = 2;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerVal: string | null, fallbackMs: number): number {
  if (!headerVal) return fallbackMs;
  const trimmed = headerVal.trim();
  const asSeconds = Number.parseFloat(trimmed);
  if (Number.isFinite(asSeconds) && asSeconds > 0) {
    return Math.min(10000, Math.max(1000, Math.round(asSeconds * 1000)));
  }
  const asDateMs = Date.parse(trimmed);
  if (Number.isFinite(asDateMs)) {
    const diff = asDateMs - Date.now();
    if (diff > 0) {
      return Math.min(10000, Math.max(1000, diff));
    }
  }
  return fallbackMs;
}

/**
 * Validates and parses a user-uploaded saved Screener.in company HTML page into
 * PeerLens's strict 1st-level ScreenerData structure.
 */
export function parseUploadedScreenerHtml(
  html: string,
  preferredTicker?: string,
  fileName?: string,
): ScreenerData {
  if (typeof html !== 'string' || !html.trim()) {
    throw new Error(`Uploaded file "${fileName || 'HTML'}" is empty.`);
  }
  if (Buffer.byteLength(html, 'utf8') > MAX_UPLOADED_HTML_BYTES) {
    throw new Error(
      `Uploaded file "${fileName || 'HTML'}" exceeds the 5 MB size limit. Save the Screener.in page as "Webpage, HTML Only" and try again.`,
    );
  }

  const meta = detectScreenerHtmlMetadata(html, fileName);
  const explicitTicker = preferredTicker ? sanitizeTicker(preferredTicker) : null;
  const ticker = explicitTicker || meta.detectedTicker;

  if (!ticker) {
    throw new Error(
      `Could not auto-detect an NSE/BSE ticker symbol from "${fileName || 'uploaded file'}". Enter the ticker symbol next to the file and try again.`,
    );
  }

  const parsed = parseScreenerHtml(html, ticker, meta.detectedSourceType);
  const hasFundamentals =
    parsed.quarters.rows.length >= 2 || parsed.profitLoss.rows.length >= 2;

  if (!hasFundamentals) {
    throw new Error(
      `"${fileName || ticker}" does not appear to contain Screener.in financial tables (Quarters / Profit & Loss). Save the full company page from screener.in/company/${ticker}/ and upload the .html file.`,
    );
  }

  return parsed;
}

/**
 * Live fetcher for Screener.in HTML pages with polite 429/503 exponential backoff
 * and inter-attempt spacing so multi-stock sessions do not trigger rate limiting.
 * Tries consolidated financials first; falls back to standalone if consolidated is unavailable or empty.
 */
export async function fetchScreenerCompanyData(rawTicker: string): Promise<ScreenerData> {
  const ticker = sanitizeTicker(rawTicker);
  if (!ticker) {
    throw new Error(`Invalid ticker symbol: "${rawTicker}"`);
  }

  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  const attempts: { url: string; sourceType: 'consolidated' | 'standalone' }[] = [
    {
      url: `https://www.screener.in/company/${encodeURIComponent(ticker)}/consolidated/`,
      sourceType: 'consolidated',
    },
    {
      url: `https://www.screener.in/company/${encodeURIComponent(ticker)}/`,
      sourceType: 'standalone',
    },
  ];

  let lastErr: Error | null = null;

  for (let attemptIdx = 0; attemptIdx < attempts.length; attemptIdx++) {
    const attempt = attempts[attemptIdx];
    if (attemptIdx > 0) {
      await sleepMs(SCREENER_FALLBACK_PAUSE_MS);
    }

    for (let retry = 0; retry <= SCREENER_MAX_RETRIES; retry++) {
      try {
        const res = await fetch(attempt.url, {
          headers,
          signal: AbortSignal.timeout(12000),
        });

        if (res.status === 404) {
          lastErr = new Error(`Ticker ${ticker} was not found on Screener.in`);
          break;
        }

        if (res.status === 429 || res.status === 503 || res.status === 408) {
          const isRateLimit = res.status === 429;
          if (retry < SCREENER_MAX_RETRIES) {
            const baseBackoff = 2500 * Math.pow(2, retry) + Math.floor(Math.random() * 400);
            const waitMs = parseRetryAfterMs(res.headers.get('retry-after'), baseBackoff);
            await sleepMs(waitMs);
            continue;
          }
          lastErr = new Error(
            isRateLimit
              ? `Screener.in rate-limited requests (HTTP 429) for ${ticker}. Wait a moment to retry or upload the saved Screener.in HTML page.`
              : `Screener.in temporarily unavailable (HTTP ${res.status}) for ${ticker}. Retry or upload the saved HTML page.`,
          );
          break;
        }

        if (!res.ok) {
          lastErr = new Error(`Screener.in returned HTTP ${res.status} for ${ticker}`);
          break;
        }

        const html = await res.text();
        const parsed = parseScreenerHtml(html, ticker, attempt.sourceType);

        const hasFundamentals =
          parsed.quarters.rows.length >= 2 || parsed.profitLoss.rows.length >= 2;
        const isDegenerateConsolidated =
          attempt.sourceType === 'consolidated' &&
          (parsed.topRatios.marketCapCr === null ||
            parsed.quarters.columns.some((c) => /\(S\)\s*$/i.test(c)));

        if (hasFundamentals && !isDegenerateConsolidated) {
          return parsed;
        }

        lastErr = new Error(`No complete ${attempt.sourceType} financials found for ${ticker}`);
        break;
      } catch (err) {
        if (retry < SCREENER_MAX_RETRIES) {
          const waitMs = 1800 * (retry + 1);
          await sleepMs(waitMs);
          continue;
        }
        lastErr = err instanceof Error ? err : new Error(String(err));
        break;
      }
    }
  }

  throw lastErr ?? new Error(`Unable to fetch Screener.in data for ${ticker}`);
}
