import { load, type CheerioAPI } from 'cheerio';

const VALID_TICKER_RE = /^[A-Z0-9&-]{1,20}$/;

function sanitizeTickerLocal(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, '');
  if (!cleaned || !VALID_TICKER_RE.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function extractScreenerBasicIndustry($: CheerioAPI): string | undefined {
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
      const candidate = sanitizeTickerLocal(decodeURIComponent(companyMatch[1]));
      if (candidate && !/^\d+$/.test(candidate)) {
        detectedTicker = candidate;
      }
    }
    const nseMatch =
      url.match(/[?&]symbol=([^&#]+)/i) || url.match(/nseindia\.com\/.*\/([A-Z0-9&-]{1,20})/i);
    if (nseMatch && !detectedTicker) {
      const candidate = sanitizeTickerLocal(decodeURIComponent(nseMatch[1]));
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
      detectedTicker = sanitizeTickerLocal(nseLabelMatch[1]);
    }
  }

  // Fallback to clean filename stem (e.g. "TRENT.html" or "V2RETAIL_screener.html")
  if (!detectedTicker && fallbackFileName) {
    const baseName = fallbackFileName.replace(/\.(html?|xhtml)$/i, '').trim();
    const direct = sanitizeTickerLocal(baseName);
    if (direct && !/^(SCREENER|COMPANY|INDEX|PAGE)$/i.test(direct)) {
      detectedTicker = direct;
    } else {
      const firstToken = baseName.split(/[\s_().]+/)[0] || '';
      const tokenCandidate = sanitizeTickerLocal(firstToken);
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
