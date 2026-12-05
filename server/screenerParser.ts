import { load, type CheerioAPI, type Cheerio } from 'cheerio';
import type { Element } from 'domhandler';
import type {
  FinancialRow,
  FinancialTable,
  ScreenerData,
  ScreenerTopRatios,
} from '../src/types/financial.ts';

const VALID_TICKER_RE = /^[A-Z0-9&-]{1,20}$/;

/**
 * Sanitizes and validates an Indian NSE/BSE stock symbol.
 * Returns normalized uppercase ticker or null if invalid.
 */
export function sanitizeTicker(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, '');
  if (!cleaned || !VALID_TICKER_RE.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Parses Screener.in formatted numbers (Indian/Western commas, %, Cr., Rs, +/-).
 */
export function parseScreenerNumber(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/₹|Rs\.?|Cr\.?|%/gi, '')
    .replace(/,/g, '')
    .replace(/\u2212/g, '-') // unicode minus
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '--' || cleaned.toLowerCase() === 'n/a') {
    return null;
  }
  const match = cleaned.match(/^([+-]?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Converts a Screener period header (e.g. "Sep 2026", "Mar 2025") into its month-end UTC Date.
 * Returns null for "TTM" or non-date labels.
 */
export function parseScreenerPeriodToDate(label: string): Date | null {
  const trimmed = label.trim();
  if (!trimmed || trimmed.toUpperCase() === 'TTM') return null;

  const months: Record<string, number> = {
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

  const match = trimmed.match(/^([A-Za-z]{3})\s+(\d{4})(?:\s*\([^)]*\))?$/);
  if (!match) return null;

  const monthIdx = months[match[1].toLowerCase()];
  const year = Number.parseInt(match[2], 10);
  if (monthIdx === undefined || !Number.isFinite(year)) return null;

  // Day 0 of next month is last day of monthIdx
  return new Date(Date.UTC(year, monthIdx + 1, 0));
}

function cleanRowLabel($: CheerioAPI, firstCell: Cheerio<Element>): string {
  const cloned = firstCell.clone();
  // Remove expandable '+' icons, tooltips, helper text, and nested schedule descriptions
  cloned.find('.blue-icon, .tooltip, .sub-text, .ink-600, small, .help, div').remove();
  const text = cloned
    .text()
    .replace(/\s+/g, ' ')
    .replace(/\s*\+\s*$/, '')
    .replace(/\s*-\s*$/, '')
    .trim();
  return text;
}

function isNestedOrExcludedRow(
  cls: string,
  label: string,
  trEl: Cheerio<Element>,
  sectionId: string,
): boolean {
  const lowerCls = cls.toLowerCase();
  const lowerLabel = label.toLowerCase();

  // Strictly exclude child drill-down schedules, nested sub-rows, and PDF download rows
  if (!label || lowerLabel === 'raw pdf' || lowerLabel === 'pdf') return true;
  if (trEl.attr('data-parent') || trEl.attr('data-child')) return true;
  if (/\b(child|nested|detail|hidden|sub-row)\b/.test(lowerCls)) return true;

  // Exclude Screener inline compact YoY growth sparkline rows from main 1st-level statement items
  if (/\bcompact\b/.test(lowerCls)) return true;

  // In Cash Flow, allow Screener's 1st-level summary rows ("Free Cash Flow", "CFO/EBITDA")
  // even when styled with class "sub", while excluding any other unrecognized sub-rows.
  if (
    sectionId === 'cash-flow' &&
    /\bsub\b/.test(lowerCls) &&
    lowerLabel !== 'free cash flow' &&
    lowerLabel !== 'cfo/ebitda' &&
    lowerLabel !== 'cfo / ebitda'
  ) {
    return true;
  }

  return false;
}

function extractFirstLevelTable(
  $: CheerioAPI,
  tableEl: Cheerio<Element>,
  sectionId: string,
): FinancialTable {
  if (!tableEl.length) {
    return { columns: [], rows: [] };
  }

  const columns: string[] = [];
  tableEl.find('thead th').each((idx, th) => {
    if (idx === 0) return; // first header cell is blank row-label header
    const colText = $(th).text().replace(/\s+/g, ' ').trim();
    if (colText) columns.push(colText);
  });

  const rows: FinancialRow[] = [];
  tableEl.find('tbody > tr').each((_, tr) => {
    const trEl = $(tr);
    const cls = trEl.attr('class') || '';
    const cells = trEl.children('td');
    if (cells.length < 2) return;

    const label = cleanRowLabel($, cells.eq(0));
    if (isNestedOrExcludedRow(cls, label, trEl, sectionId)) return;

    const rawValues: string[] = [];
    const values: (number | null)[] = [];
    let percentHits = 0;

    for (let i = 1; i <= columns.length; i++) {
      const cellText = cells.eq(i).text().replace(/\s+/g, ' ').trim();
      rawValues.push(cellText);
      if (cellText.includes('%')) percentHits++;
      values.push(parseScreenerNumber(cellText));
    }

    const isPercent =
      label.includes('%') ||
      (percentHits > 0 && percentHits >= Math.ceil(columns.length / 3));

    rows.push({
      label,
      values,
      rawValues,
      isStrong: /\bstrong\b/i.test(cls),
      isPercent,
    });
  });

  return { columns, rows };
}

function extractTopRatios($: CheerioAPI): ScreenerTopRatios {
  const ratios: ScreenerTopRatios = {
    marketCapCr: null,
    currentPrice: null,
    high52W: null,
    low52W: null,
    stockPE: null,
    bookValue: null,
    dividendYieldPct: null,
    rocePct: null,
    roePct: null,
    faceValue: null,
  };

  $('#top-ratios li').each((_, li) => {
    const name = $(li).find('.name').text().replace(/\s+/g, ' ').trim().toLowerCase();
    const valText = $(li).find('.value').text().replace(/\s+/g, ' ').trim();

    if (name.includes('market cap')) {
      ratios.marketCapCr = parseScreenerNumber(valText);
    } else if (name.includes('current price')) {
      ratios.currentPrice = parseScreenerNumber(valText);
    } else if (name.includes('high / low')) {
      const parts = valText.split('/');
      if (parts.length === 2) {
        ratios.high52W = parseScreenerNumber(parts[0]);
        ratios.low52W = parseScreenerNumber(parts[1]);
      }
    } else if (name.includes('stock p/e')) {
      ratios.stockPE = parseScreenerNumber(valText);
    } else if (name.includes('book value')) {
      ratios.bookValue = parseScreenerNumber(valText);
    } else if (name.includes('dividend yield')) {
      ratios.dividendYieldPct = parseScreenerNumber(valText);
    } else if (name === 'roce') {
      ratios.rocePct = parseScreenerNumber(valText);
    } else if (name === 'roe') {
      ratios.roePct = parseScreenerNumber(valText);
    } else if (name.includes('face value')) {
      ratios.faceValue = parseScreenerNumber(valText);
    }
  });

  return ratios;
}

function extractScreenerBasicIndustry($: CheerioAPI): string | undefined {
  const explicitBasic = $('#peers a[href*="/market/"][title*="Basic Industry" i]')
    .first()
    .text()
    .replace(/\s+/g, ' ')
    .trim();
  if (explicitBasic) return explicitBasic;

  const marketLinks = $('#peers a[href*="/market/"]');
  if (marketLinks.length > 0) {
    const lastText = marketLinks
      .last()
      .text()
      .replace(/\s+/g, ' ')
      .trim();
    if (lastText) return lastText;
  }
  return undefined;
}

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

export interface DetectedScreenerHtmlMeta {
  detectedTicker: string | null;
  detectedSourceType: 'consolidated' | 'standalone';
  companyName: string | null;
}

/**
 * Inspects a saved Screener.in HTML page (without executing scripts) to infer the
 * NSE/BSE ticker symbol, company name, and whether Consolidated or Standalone figures
 * were saved.
 */
export function detectScreenerHtmlMetadata(
  html: string,
  fallbackFileName?: string,
): DetectedScreenerHtmlMeta {
  const $ = load(html);

  const companyName = $('h1').first().text().replace(/\s+/g, ' ').trim() || null;

  const candidateUrls: string[] = [];
  const canonical = $('link[rel="canonical"]').attr('href');
  if (canonical) candidateUrls.push(canonical);
  const ogUrl = $('meta[property="og:url"]').attr('content');
  if (ogUrl) candidateUrls.push(ogUrl);

  // Also inspect header / top company links
  $('#top a[href*="/company/"], .company-links a[href], header a[href*="/company/"]').each(
    (_, el) => {
      const href = $(el).attr('href');
      if (href) candidateUrls.push(href);
    },
  );

  let detectedTicker: string | null = null;
  let sawConsolidatedUrl = false;
  let sawStandaloneHint = false;

  for (const url of candidateUrls) {
    if (/\/consolidated\/?/i.test(url)) {
      sawConsolidatedUrl = true;
    }
    const companyMatch = url.match(/\/company\/([^/?#]+)/i);
    if (companyMatch && !detectedTicker) {
      const candidate = sanitizeTicker(decodeURIComponent(companyMatch[1]));
      if (candidate && !/^\d+$/.test(candidate)) {
        detectedTicker = candidate;
      }
    }
    const nseMatch = url.match(/[?&]symbol=([^&#]+)/i) || url.match(/nseindia\.com\/.*\/([A-Z0-9&-]{1,20})/i);
    if (nseMatch && !detectedTicker) {
      const candidate = sanitizeTicker(decodeURIComponent(nseMatch[1]));
      if (candidate) {
        detectedTicker = candidate;
      }
    }
  }

  // Look for explicit "NSE: TRENT" label in Screener's .company-links block
  if (!detectedTicker) {
    const linksText = $('.company-links, #top .sub').text();
    const nseLabelMatch = linksText.match(/\bNSE:\s*([A-Z0-9&-]{1,20})\b/i);
    if (nseLabelMatch) {
      detectedTicker = sanitizeTicker(nseLabelMatch[1]);
    }
  }

  // Fallback to clean filename stem (e.g. "TRENT.html" or "V2RETAIL_screener.html")
  if (!detectedTicker && fallbackFileName) {
    const baseName = fallbackFileName.replace(/\.(html?|xhtml)$/i, '').trim();
    const direct = sanitizeTicker(baseName);
    if (direct && !/^(SCREENER|COMPANY|INDEX|PAGE)$/i.test(direct)) {
      detectedTicker = direct;
    } else {
      const firstToken = baseName.split(/[\s_().]+/)[0] || '';
      const tokenCandidate = sanitizeTicker(firstToken);
      if (
        tokenCandidate &&
        tokenCandidate.length >= 2 &&
        !/^(SCREENER|COMPANY|INDEX|PAGE|WWW|HTTPS?)$/i.test(tokenCandidate)
      ) {
        detectedTicker = tokenCandidate;
      }
    }
  }

  // Determine consolidated vs standalone from active figures label
  const bodySubText = $('#quarters .sub, #profit-loss .sub, .sub').first().text().toLowerCase();
  if (bodySubText.includes('standalone figures')) {
    sawStandaloneHint = true;
  } else if (bodySubText.includes('consolidated figures')) {
    sawConsolidatedUrl = true;
  }

  const detectedSourceType: 'consolidated' | 'standalone' =
    sawConsolidatedUrl && !sawStandaloneHint ? 'consolidated' : 'standalone';

  return {
    detectedTicker,
    detectedSourceType,
    companyName,
  };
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
