import * as cheerio from 'cheerio';
import type { ScreenerMarketIndustry } from '../../src/types/financial.ts';

export const SCREENER_ORIGIN = 'https://www.screener.in';
const ALLOWED_SCREENER_HOSTS = new Set(['www.screener.in', 'screener.in']);
const MARKET_PATH_PATTERN = /^\/market\/(?:[A-Za-z0-9_-]+\/)*$/;
export const MAX_MARKET_PAGE = 10;

export function parseScreenerNumber(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').replace(/%/g, '').replace(/₹/g, '').trim();
  if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned.toLowerCase() === 'n/a') {
    return null;
  }
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

export interface ValidatedScreenerMarketTarget {
  path: string;
  canonicalUrl: string;
  page: number;
}

/**
 * Strictly validates and canonicalizes a user-supplied Screener.in `/market/` path or full URL.
 * Prevents SSRF by enforcing HTTPS, allowlisted Screener hostnames, and `/market/...` path characters only.
 */
export function validateScreenerMarketPath(
  rawInput: string,
  rawPage?: unknown,
): ValidatedScreenerMarketTarget {
  const trimmed = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!trimmed) {
    throw new Error('Provide a Screener.in /market/ industry path or URL.');
  }

  let parsedUrl: URL;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\') || trimmed.includes('..')) {
      throw new Error('Invalid Screener.in market path.');
    }
    try {
      parsedUrl = new URL(trimmed, SCREENER_ORIGIN);
    } catch {
      throw new Error('Invalid Screener.in market path.');
    }
  } else {
    try {
      parsedUrl = new URL(trimmed);
    } catch {
      throw new Error('Invalid URL. Paste a https://www.screener.in/market/... link.');
    }
  }

  if (parsedUrl.protocol !== 'https:') {
    throw new Error('Only HTTPS Screener.in market URLs are allowed.');
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (!ALLOWED_SCREENER_HOSTS.has(host)) {
    throw new Error('Only www.screener.in/market/ URLs are allowed.');
  }

  if (parsedUrl.username || parsedUrl.password) {
    throw new Error('Invalid Screener.in market URL.');
  }

  let normalizedPath = parsedUrl.pathname.trim();
  if (normalizedPath.includes('..') || normalizedPath.includes('//')) {
    throw new Error('Invalid Screener.in market path.');
  }
  if (!normalizedPath.endsWith('/')) {
    normalizedPath = `${normalizedPath}/`;
  }

  if (!MARKET_PATH_PATTERN.test(normalizedPath)) {
    throw new Error(
      'Path must be a valid Screener.in market or industry path (e.g. /market/IN02/IN0201/IN020101/IN020101002/).',
    );
  }

  let page = 1;
  const pageCandidate =
    rawPage !== undefined && rawPage !== null && rawPage !== ''
      ? String(rawPage)
      : parsedUrl.searchParams.get('page');

  if (pageCandidate !== null && pageCandidate !== '') {
    const parsedPage = Number.parseInt(pageCandidate, 10);
    if (!Number.isFinite(parsedPage) || parsedPage < 1 || parsedPage > MAX_MARKET_PAGE) {
      throw new Error(`Page number must be between 1 and ${MAX_MARKET_PAGE}.`);
    }
    page = parsedPage;
  }

  const canonicalUrl = `${SCREENER_ORIGIN}${normalizedPath}${page > 1 ? `?page=${page}` : ''}`;
  return {
    path: normalizedPath,
    canonicalUrl,
    page,
  };
}

/**
 * Parses the public Screener.in `/market/` directory HTML into a structured list of industries.
 */
export function parseScreenerMarketDirectoryHtml(html: string): ScreenerMarketIndustry[] {
  const $ = cheerio.load(html);
  const industries: ScreenerMarketIndustry[] = [];
  const seenPaths = new Set<string>();

  $('table.data-table tr').each((_idx, tr) => {
    const link = $(tr).find('a[href^="/market/"]').first();
    if (!link.length) return;

    const rawHref = (link.attr('href') || '').trim();
    if (!rawHref) return;

    let validated: ValidatedScreenerMarketTarget;
    try {
      validated = validateScreenerMarketPath(rawHref);
    } catch {
      return;
    }

    if (validated.path === '/market/' || seenPaths.has(validated.path)) return;
    seenPaths.add(validated.path);

    const cells = $(tr)
      .find('td')
      .map((_i, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();

    const name = link.text().replace(/\s+/g, ' ').trim();
    if (!name) return;

    industries.push({
      path: validated.path,
      url: `${SCREENER_ORIGIN}${validated.path}`,
      name,
      companyCount: cells.length > 2 ? parseScreenerNumber(cells[2]) : null,
      totalMarketCapCr: cells.length > 3 ? parseScreenerNumber(cells[3]) : null,
      medianMarketCapCr: cells.length > 4 ? parseScreenerNumber(cells[4]) : null,
      medianPe: cells.length > 5 ? parseScreenerNumber(cells[5]) : null,
      salesGrowthPct: cells.length > 6 ? parseScreenerNumber(cells[6]) : null,
      opmPct: cells.length > 7 ? parseScreenerNumber(cells[7]) : null,
      rocePct: cells.length > 8 ? parseScreenerNumber(cells[8]) : null,
      return1yPct: cells.length > 9 ? parseScreenerNumber(cells[9]) : null,
    });
  });

  return industries;
}
