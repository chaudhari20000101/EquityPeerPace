import * as cheerio from 'cheerio';
import type {
  ScreenerIndustryDetailResponse,
  ScreenerMarketBreadcrumb,
  ScreenerMarketCompany,
  ScreenerMarketDirectoryResponse,
} from '../src/types/financial.ts';
import {
  MAX_MARKET_PAGE,
  SCREENER_ORIGIN,
  parseScreenerMarketDirectoryHtml,
  parseScreenerNumber,
  validateScreenerMarketPath,
} from './screener/screenerMarketDirectory.ts';

export {
  parseScreenerMarketDirectoryHtml,
  validateScreenerMarketPath,
  type ValidatedScreenerMarketTarget,
} from './screener/screenerMarketDirectory.ts';

const COMPANY_LINK_PATTERN = /^\/company\/([A-Za-z0-9&._-]+)\/(consolidated\/)?$/i;

const SCREENER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
};

/**
 * Parses a Screener.in `/market/<sector>/<industry>/` page into company rows, breadcrumbs, and pagination metadata.
 */
export function parseScreenerIndustryCompaniesHtml(
  html: string,
  industryPath: string,
  requestedPage = 1,
): Omit<ScreenerIndustryDetailResponse, 'fetchedAt' | 'fromCache'> {
  const $ = cheerio.load(html);

  const rawHeading = $('h1').first().text().replace(/\s+/g, ' ').trim();
  const industryName = rawHeading
    ? rawHeading.replace(/\s+Companies$/i, '').trim()
    : industryPath.replace(/^\/market\/|\/$/g, '');

  // Extract breadcrumbs outside the main company data table
  const breadcrumbs: ScreenerMarketBreadcrumb[] = [];
  const seenCrumbs = new Set<string>();
  $('a[href^="/market/"]').each((_idx, el) => {
    if ($(el).closest('table.data-table').length > 0) return;
    if ($(el).closest('header, nav, footer').length > 0) return;
    const rawHref = ($(el).attr('href') || '').trim();
    const label = $(el).text().replace(/\s+/g, ' ').trim();
    if (!rawHref || !label) return;
    try {
      const validated = validateScreenerMarketPath(rawHref);
      if (seenCrumbs.has(validated.path)) return;
      seenCrumbs.add(validated.path);
      breadcrumbs.push({
        label,
        path: validated.path,
        url: `${SCREENER_ORIGIN}${validated.path}`,
      });
    } catch {
      // Skip non-market links
    }
  });

  // Detect table header column indices dynamically in case Screener adjusts order
  const headers = $('table.data-table tr')
    .first()
    .find('th')
    .map((_i, th) => $(th).text().replace(/\s+/g, ' ').trim().toLowerCase())
    .get();

  const findCol = (keywords: string[], fallbackIdx: number): number => {
    if (headers.length === 0) return fallbackIdx;
    const idx = headers.findIndex((h) => keywords.some((kw) => h.includes(kw)));
    return idx >= 0 ? idx : fallbackIdx;
  };

  const idxCmp = findCol(['cmp'], 2);
  const idxPe = findCol(['p/e'], 3);
  const idxMcap = findCol(['mar cap', 'market cap'], 4);
  const idxDivYld = findCol(['div yld'], 5);
  const idxNpQtr = findCol(['np qtr'], 6);
  const idxQtrProfitVar = findCol(['qtr profit var'], 7);
  const idxSalesQtr = findCol(['sales qtr'], 8);
  const idxQtrSalesVar = findCol(['qtr sales var'], 9);
  const idxRoce = findCol(['roce'], 10);

  const companies: ScreenerMarketCompany[] = [];
  const seenTickers = new Set<string>();

  $('table.data-table tr').each((_idx, tr) => {
    const link = $(tr).find('a[href^="/company/"]').first();
    if (!link.length) return;

    const rawHref = (link.attr('href') || '').trim();
    const match = rawHref.match(COMPANY_LINK_PATTERN);
    if (!match) return;

    const ticker = match[1].toUpperCase().trim();
    if (!ticker || seenTickers.has(ticker)) return;
    seenTickers.add(ticker);

    const isConsolidated = Boolean(match[2]);
    const isBseNumericCode = /^\d+$/.test(ticker);
    const name = link.text().replace(/\s+/g, ' ').trim() || ticker;

    const cells = $(tr)
      .find('td')
      .map((_i, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();

    const cellNum = (colIdx: number): number | null =>
      colIdx >= 0 && colIdx < cells.length ? parseScreenerNumber(cells[colIdx]) : null;

    companies.push({
      name,
      ticker,
      screenerPath: rawHref,
      screenerUrl: `${SCREENER_ORIGIN}${rawHref}`,
      isConsolidated,
      isBseNumericCode,
      cmp: cellNum(idxCmp),
      pe: cellNum(idxPe),
      marketCapCr: cellNum(idxMcap),
      divYieldPct: cellNum(idxDivYld),
      npQtrCr: cellNum(idxNpQtr),
      qtrProfitVarPct: cellNum(idxQtrProfitVar),
      salesQtrCr: cellNum(idxSalesQtr),
      qtrSalesVarPct: cellNum(idxQtrSalesVar),
      rocePct: cellNum(idxRoce),
    });
  });

  // Detect pagination count from `?page=N` links
  let totalPages = Math.max(1, requestedPage);
  $('a[href*="page="]').each((_idx, el) => {
    const href = ($(el).attr('href') || '').trim();
    const pageMatch = href.match(/[?&]page=(\d+)/);
    if (pageMatch) {
      const p = Number.parseInt(pageMatch[1], 10);
      if (Number.isFinite(p) && p > totalPages && p <= MAX_MARKET_PAGE) {
        totalPages = p;
      }
    }
  });

  const normalizedPath = industryPath.endsWith('/') ? industryPath : `${industryPath}/`;

  return {
    industryPath: normalizedPath,
    industryUrl: `${SCREENER_ORIGIN}${normalizedPath}`,
    industryName,
    breadcrumbs,
    companies,
    page: requestedPage,
    totalPages,
  };
}

/**
 * Auto-detects and parses a user-uploaded saved Screener.in `/market/` HTML page
 * (either the master industry directory or a specific industry's companies table).
 */
export function parseUploadedScreenerMarketHtml(
  html: string,
  fallbackPath = '/market/uploaded/',
):
  | { kind: 'directory'; directory: ScreenerMarketDirectoryResponse }
  | { kind: 'industry'; industry: ScreenerIndustryDetailResponse } {
  const fetchedAt = new Date().toISOString();

  // Check for company links first (specific industry page)
  const industryParsed = parseScreenerIndustryCompaniesHtml(html, fallbackPath, 1);
  if (industryParsed.companies.length > 0) {
    return {
      kind: 'industry',
      industry: {
        ...industryParsed,
        fetchedAt,
        fromCache: false,
      },
    };
  }

  // Otherwise check for industry directory rows
  const industries = parseScreenerMarketDirectoryHtml(html);
  if (industries.length > 0) {
    return {
      kind: 'directory',
      directory: {
        industries,
        fetchedAt,
        fromCache: false,
      },
    };
  }

  throw new Error(
    'Could not find a Screener.in industry directory or company peer table in the uploaded HTML file. Save the page directly from https://www.screener.in/market/ or an industry page.',
  );
}

async function fetchScreenerHtml(url: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(url, {
      headers: SCREENER_HEADERS,
      redirect: 'follow',
      signal: controller.signal,
    });
    if (res.status === 429) {
      throw new Error(
        'Screener.in rate-limited this request (HTTP 429). Wait a moment or upload a saved Screener.in /market/ HTML page.',
      );
    }
    if (!res.ok) {
      throw new Error(`Screener.in returned HTTP ${res.status} for ${url}.`);
    }
    return await res.text();
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request to Screener.in timed out. Try again or upload a saved HTML page.');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchScreenerMarketDirectory(): Promise<ScreenerMarketDirectoryResponse> {
  const html = await fetchScreenerHtml(`${SCREENER_ORIGIN}/market/`);
  const industries = parseScreenerMarketDirectoryHtml(html);
  if (industries.length === 0) {
    throw new Error(
      'Unable to parse industries from Screener.in /market/. Try uploading a saved /market/ HTML page.',
    );
  }
  return {
    industries,
    fetchedAt: new Date().toISOString(),
    fromCache: false,
  };
}

export async function fetchScreenerIndustryCompanies(
  rawPathOrUrl: string,
  rawPage?: unknown,
): Promise<ScreenerIndustryDetailResponse> {
  const target = validateScreenerMarketPath(rawPathOrUrl, rawPage);
  if (target.path === '/market/') {
    throw new Error('Select a specific Screener.in industry path under /market/ to view companies.');
  }
  const html = await fetchScreenerHtml(target.canonicalUrl);
  const parsed = parseScreenerIndustryCompaniesHtml(html, target.path, target.page);
  if (parsed.companies.length === 0) {
    throw new Error(
      `No companies were found at ${target.canonicalUrl}. Check that the Screener.in link points to an industry company table.`,
    );
  }
  return {
    ...parsed,
    fetchedAt: new Date().toISOString(),
    fromCache: false,
  };
}
