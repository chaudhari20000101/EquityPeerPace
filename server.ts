import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  CompanyPeerData,
  ImportPriceCsvResponse,
  ImportScreenerHtmlResponse,
  ManagementGuidance,
  PeerFetchError,
  PeersApiResponse,
  PriceDataSource,
  SinglePeerApiResponse,
} from './src/types/financial.ts';
import {
  fetchScreenerCompanyData,
  parseUploadedScreenerHtml,
  sanitizeTicker,
} from './server/screenerParser.ts';
import {
  fetchWeeklyPricesWithFallback,
  parsePriceHistoryCsv,
} from './server/yahooFinance.ts';
import { extractManagementGuidance } from './server/guidanceService.ts';
import {
  fetchScreenerIndustryCompanies,
  fetchScreenerMarketDirectory,
  parseUploadedScreenerMarketHtml,
  validateScreenerMarketPath,
} from './server/screenerMarket.ts';
import type {
  ScreenerIndustryDetailResponse,
  ScreenerMarketDirectoryResponse,
} from './src/types/financial.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral in-memory session cache (no persistent database; capped to prevent unbounded RAM growth)
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const PEER_CACHE_TTL_MS = 5 * 60 * 1000;
const HTML_IMPORT_CACHE_TTL_MS = 30 * 60 * 1000;
const GUIDANCE_CACHE_TTL_MS = 15 * 60 * 1000;
const MARKET_DIRECTORY_CACHE_TTL_MS = 30 * 60 * 1000;
const MARKET_INDUSTRY_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 120;
const UPSTREAM_MIN_SPACING_MS = 1200;
const BATCH_PACING_DELAY_MS = 1500;
const MAX_HTML_IMPORT_FILES = 15;

const peerCache = new Map<string, CacheEntry<CompanyPeerData>>();
const guidanceCache = new Map<string, CacheEntry<ManagementGuidance>>();
const marketDirectoryCache = new Map<string, CacheEntry<ScreenerMarketDirectoryResponse>>();
const marketIndustryCache = new Map<string, CacheEntry<ScreenerIndustryDetailResponse>>();

// Server-side polite pacing queue to prevent concurrent burst hits to Screener.in / Yahoo Finance
let pacingTail: Promise<void> = Promise.resolve();
let lastUpstreamStartMs = 0;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function acquireUpstreamPacingSlot(): Promise<void> {
  const nextSlot = pacingTail.then(async () => {
    const elapsed = Date.now() - lastUpstreamStartMs;
    if (lastUpstreamStartMs > 0 && elapsed < UPSTREAM_MIN_SPACING_MS) {
      await sleepMs(UPSTREAM_MIN_SPACING_MS - elapsed);
    }
    lastUpstreamStartMs = Date.now();
  });
  pacingTail = nextSlot.catch(() => {});
  return nextSlot;
}

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(
  map: Map<string, CacheEntry<T>>,
  key: string,
  value: T,
  ttlMs: number,
): void {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function isRateLimitedMessage(msg: string): boolean {
  return /\b429\b|rate[- ]?limit/i.test(msg);
}

interface SinglePeerFetchOutcome {
  peer: CompanyPeerData;
  fromCache: boolean;
  warning?: string;
}

async function fetchSinglePeer(
  ticker: string,
  range: '1y' | '3y' | '5y' | '10y',
  bypassCache: boolean,
): Promise<SinglePeerFetchOutcome> {
  const cacheKey = `${ticker}:${range}`;
  if (!bypassCache) {
    const cached = getCached(peerCache, cacheKey);
    if (cached) {
      return { peer: cached, fromCache: true };
    }
  }

  await acquireUpstreamPacingSlot();

  // Fetch Screener fundamentals and multi-provider weekly prices (Yahoo -> Moneycontrol -> Groww)
  const screenerPromise = fetchScreenerCompanyData(ticker);
  const pricePromise = sleepMs(150).then(() => fetchWeeklyPricesWithFallback(ticker, range));

  const [screenerSettled, priceSettled] = await Promise.allSettled([
    screenerPromise,
    pricePromise,
  ]);

  if (screenerSettled.status === 'rejected') {
    throw screenerSettled.reason;
  }

  const screener = screenerSettled.value;
  let warning: string | undefined;

  if (priceSettled.status === 'fulfilled') {
    const prices = priceSettled.value;
    const companyName = screener.companyName || prices.companyName || ticker;
    const latestPrice = prices.latestPrice ?? screener.topRatios.currentPrice;
    const priceSourceLabel =
      prices.priceSource === 'moneycontrol'
        ? 'Moneycontrol backup'
        : prices.priceSource === 'groww'
          ? 'Groww backup'
          : 'Yahoo Finance';

    const data: CompanyPeerData = {
      ticker,
      yahooSymbol: prices.yahooSymbol,
      companyName,
      latestPrice,
      dayChangePct: prices.dayChangePct,
      currency: prices.currency,
      weeklyPrices: prices.weeklyPrices,
      screener,
      fetchedAt: new Date().toISOString(),
      dataSource: 'live',
      priceHistoryStatus: prices.weeklyPrices.length > 0 ? 'live' : 'unavailable',
      priceSource: prices.weeklyPrices.length > 0 ? prices.priceSource : 'unavailable',
      ...(prices.priceSource !== 'yahoo'
        ? { sourceNote: `Live Screener fundamentals · Weekly prices via ${priceSourceLabel}` }
        : {}),
    };

    setCached(peerCache, cacheKey, data, PEER_CACHE_TTL_MS);
    return { peer: data, fromCache: false };
  }

  // Screener succeeded but all 3 live price providers failed — return Screener-only fundamentals gracefully
  const priceErrMsg =
    priceSettled.reason instanceof Error
      ? priceSettled.reason.message
      : 'All live price providers unavailable.';
  warning = `${ticker}: Screener fundamentals loaded, but live price feeds (Yahoo, Moneycontrol, Groww) were unavailable. You can upload a price CSV file.`;

  const fallbackData: CompanyPeerData = {
    ticker,
    yahooSymbol: `${ticker}.NS`,
    companyName: screener.companyName || ticker,
    latestPrice: screener.topRatios.currentPrice,
    dayChangePct: null,
    currency: 'INR',
    weeklyPrices: [],
    screener,
    fetchedAt: new Date().toISOString(),
    dataSource: 'live',
    priceHistoryStatus: 'unavailable',
    priceSource: 'unavailable',
    sourceNote: `Screener fundamentals loaded · ${priceErrMsg}`,
  };

  setCached(peerCache, cacheKey, fallbackData, PEER_CACHE_TTL_MS);
  return { peer: fallbackData, fromCache: false, warning };
}

async function startServer(): Promise<void> {
  const app = express();
  const htmlImportJsonParser = express.json({ limit: '16mb' });
  const csvImportJsonParser = express.json({ limit: '3mb' });
  const defaultJsonParser = express.json({ limit: '256kb' });

  app.use((req, res, next) => {
    if (
      req.path === '/api/peers/import-html' ||
      req.path === '/api/screener/market/import-html'
    ) {
      htmlImportJsonParser(req, res, next);
    } else if (req.path === '/api/peer/import-price-csv') {
      csvImportJsonParser(req, res, next);
    } else {
      defaultJsonParser(req, res, next);
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, mode: IS_PROD ? 'production' : 'development' });
  });

  // Single-stock polite live endpoint used by the progressive client queue
  app.post('/api/peer', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        ticker?: unknown;
        range?: unknown;
        refresh?: unknown;
      };

      if (typeof body?.ticker !== 'string') {
        res.status(400).json({ error: 'Provide a valid Indian stock ticker symbol.' });
        return;
      }

      const ticker = sanitizeTicker(body.ticker);
      if (!ticker) {
        res.status(400).json({
          error: 'Invalid ticker format (use standard NSE/BSE alphanumeric symbol).',
        });
        return;
      }

      const allowedRanges = new Set(['1y', '3y', '5y', '10y']);
      const range =
        typeof body.range === 'string' && allowedRanges.has(body.range)
          ? (body.range as '1y' | '3y' | '5y' | '10y')
          : '5y';
      const bypassCache = body.refresh === true;

      const outcome = await fetchSinglePeer(ticker, range, bypassCache);
      const responsePayload: SinglePeerApiResponse = {
        peer: outcome.peer,
        fromCache: outcome.fromCache,
        ...(outcome.warning ? { warning: outcome.warning } : {}),
        fetchedAt: new Date().toISOString(),
      };
      res.json(responsePayload);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to fetch live financial data.';
      const rateLimited = isRateLimitedMessage(msg);
      res.status(rateLimited ? 429 : 502).json({
        error: msg,
        rateLimited,
      });
    }
  });

  // Saved Screener.in HTML page importer (1..15 files) with optional Yahoo Finance weekly prices
  app.post('/api/peers/import-html', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        files?: unknown;
        fetchYahooPrices?: unknown;
        range?: unknown;
      };

      if (!Array.isArray(body?.files) || body.files.length === 0) {
        res.status(400).json({ error: 'Select at least one saved Screener.in .html file.' });
        return;
      }

      if (body.files.length > MAX_HTML_IMPORT_FILES) {
        res.status(400).json({
          error: `Upload up to ${MAX_HTML_IMPORT_FILES} saved Screener.in HTML files at once.`,
        });
        return;
      }

      const allowedRanges = new Set(['1y', '3y', '5y', '10y']);
      const range =
        typeof body.range === 'string' && allowedRanges.has(body.range)
          ? (body.range as '1y' | '3y' | '5y' | '10y')
          : '5y';
      const shouldFetchYahoo = body.fetchYahooPrices !== false;

      const peers: CompanyPeerData[] = [];
      const warnings: string[] = [];
      const errors: PeerFetchError[] = [];

      for (let i = 0; i < body.files.length; i++) {
        const rawItem = body.files[i];
        if (!rawItem || typeof rawItem !== 'object') {
          errors.push({
            ticker: `FILE_${i + 1}`,
            message: 'Invalid upload payload.',
          });
          continue;
        }

        const item = rawItem as {
          fileName?: unknown;
          ticker?: unknown;
          html?: unknown;
        };
        const fileName =
          typeof item.fileName === 'string' && item.fileName.trim()
            ? item.fileName.trim().slice(0, 140)
            : `screener_${i + 1}.html`;
        const preferredTicker = typeof item.ticker === 'string' ? item.ticker.trim() : undefined;
        const html = typeof item.html === 'string' ? item.html : '';

        try {
          const screener = parseUploadedScreenerHtml(html, preferredTicker, fileName);

          let yahooSymbol = `${screener.ticker}.NS`;
          let latestPrice = screener.topRatios.currentPrice;
          let dayChangePct: number | null = null;
          let currency = 'INR';
          let weeklyPrices: CompanyPeerData['weeklyPrices'] = [];
          let priceHistoryStatus: 'live' | 'unavailable' = 'unavailable';
          let priceSource: PriceDataSource = 'unavailable';
          let sourceNote = 'Imported from saved Screener.in HTML · Screener-only fundamentals';

          if (shouldFetchYahoo) {
            if (i > 0) {
              await sleepMs(450);
            }
            try {
              const prices = await fetchWeeklyPricesWithFallback(screener.ticker, range);
              yahooSymbol = prices.yahooSymbol;
              latestPrice = prices.latestPrice ?? screener.topRatios.currentPrice;
              dayChangePct = prices.dayChangePct;
              currency = prices.currency;
              weeklyPrices = prices.weeklyPrices;
              priceHistoryStatus = prices.weeklyPrices.length > 0 ? 'live' : 'unavailable';
              priceSource = prices.weeklyPrices.length > 0 ? prices.priceSource : 'unavailable';
              const providerLabel =
                prices.priceSource === 'moneycontrol'
                  ? 'Moneycontrol backup'
                  : prices.priceSource === 'groww'
                    ? 'Groww backup'
                    : 'Yahoo Finance';
              sourceNote = `Imported from saved Screener.in HTML · Weekly prices via ${providerLabel}`;
            } catch {
              warnings.push(
                `${screener.ticker}: Imported Screener fundamentals successfully, but live price feeds (Yahoo, Moneycontrol, Groww) were unavailable. You can upload a price CSV file.`,
              );
              sourceNote =
                'Imported from saved Screener.in HTML · Screener-only fundamentals (live prices unavailable)';
            }
          }

          const peerData: CompanyPeerData = {
            ticker: screener.ticker,
            yahooSymbol,
            companyName: screener.companyName || screener.ticker,
            latestPrice,
            dayChangePct,
            currency,
            weeklyPrices,
            screener,
            fetchedAt: new Date().toISOString(),
            dataSource: 'screener_html',
            priceHistoryStatus,
            priceSource,
            sourceNote,
          };

          setCached(peerCache, `${screener.ticker}:${range}`, peerData, HTML_IMPORT_CACHE_TTL_MS);
          peers.push(peerData);
        } catch (parseErr) {
          const fallbackLabel =
            (preferredTicker && sanitizeTicker(preferredTicker)) || fileName;
          errors.push({
            ticker: fallbackLabel,
            message:
              parseErr instanceof Error
                ? parseErr.message
                : `Failed to parse Screener.in HTML from "${fileName}".`,
          });
        }
      }

      const payload: ImportScreenerHtmlResponse = {
        peers,
        warnings,
        errors,
        fetchedAt: new Date().toISOString(),
      };
      res.json(payload);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected server error importing HTML file.';
      res.status(500).json({ error: msg });
    }
  });

  // Manual historical price CSV upload endpoint (resamples daily/weekly CSV to canonical IST Fridays)
  app.post('/api/peer/import-price-csv', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        ticker?: unknown;
        csvText?: unknown;
        fileName?: unknown;
      };

      if (typeof body?.ticker !== 'string') {
        res.status(400).json({ error: 'Select a valid stock ticker for the price CSV.' });
        return;
      }

      const ticker = sanitizeTicker(body.ticker);
      if (!ticker) {
        res.status(400).json({ error: 'Invalid NSE/BSE ticker symbol.' });
        return;
      }

      if (typeof body?.csvText !== 'string' || !body.csvText.trim()) {
        res.status(400).json({ error: 'Uploaded CSV file is empty.' });
        return;
      }

      const fileName =
        typeof body.fileName === 'string' && body.fileName.trim()
          ? body.fileName.trim().slice(0, 140)
          : `${ticker}_prices.csv`;

      const parsed = parsePriceHistoryCsv(body.csvText, fileName);

      // Update any existing server-cached peer records for this ticker so session reloads keep CSV prices
      for (const rangeKey of ['1y', '3y', '5y', '10y'] as const) {
        const key = `${ticker}:${rangeKey}`;
        const existing = getCached(peerCache, key);
        if (existing) {
          setCached(
            peerCache,
            key,
            {
              ...existing,
              latestPrice: parsed.latestPrice,
              dayChangePct: null,
              weeklyPrices: parsed.weeklyPrices,
              priceHistoryStatus: 'live',
              priceSource: 'csv',
              sourceNote: `Weekly prices imported from CSV (${fileName})`,
            },
            HTML_IMPORT_CACHE_TTL_MS,
          );
        }
      }

      const payload: ImportPriceCsvResponse = {
        ticker,
        weeklyPrices: parsed.weeklyPrices,
        latestPrice: parsed.latestPrice,
        priceSource: 'csv',
        dateRangeLabel: parsed.dateRangeLabel,
        rowCount: parsed.rawRowCount,
        fetchedAt: new Date().toISOString(),
      };

      res.json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse uploaded price CSV.';
      res.status(400).json({ error: msg });
    }
  });

  // Backward-compatible batch endpoint upgraded to sequential polite pacing
  app.post('/api/peers', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        tickers?: unknown;
        range?: unknown;
        refresh?: unknown;
      };

      if (!Array.isArray(body?.tickers)) {
        res.status(400).json({ error: 'Provide an array of 1 to 15 Indian ticker symbols.' });
        return;
      }

      const uniqueTickers: string[] = [];
      const invalidTickers: string[] = [];

      for (const item of body.tickers) {
        if (typeof item !== 'string') continue;
        const clean = sanitizeTicker(item);
        if (!clean) {
          if (item.trim()) invalidTickers.push(item.trim().slice(0, 24));
          continue;
        }
        if (!uniqueTickers.includes(clean)) {
          uniqueTickers.push(clean);
        }
      }

      if (uniqueTickers.length < 1) {
        res.status(400).json({
          error: 'Enter at least 1 valid Indian ticker symbol (e.g., TRENT).',
        });
        return;
      }

      if (uniqueTickers.length > 15) {
        res.status(400).json({
          error: 'Maximum 15 companies can be compared at once. Remove extra tickers to continue.',
        });
        return;
      }

      const allowedRanges = new Set(['1y', '3y', '5y', '10y']);
      const range =
        typeof body.range === 'string' && allowedRanges.has(body.range)
          ? (body.range as '1y' | '3y' | '5y' | '10y')
          : '5y';
      const bypassCache = body.refresh === true;

      const peers: CompanyPeerData[] = [];
      const errors: PeerFetchError[] = invalidTickers.map((t) => ({
        ticker: t,
        message: 'Invalid ticker format (use NSE/BSE alphanumeric symbol).',
      }));

      for (let i = 0; i < uniqueTickers.length; i++) {
        const ticker = uniqueTickers[i];
        try {
          const outcome = await fetchSinglePeer(ticker, range, bypassCache);
          peers.push(outcome.peer);
          if (!outcome.fromCache && i < uniqueTickers.length - 1) {
            await sleepMs(BATCH_PACING_DELAY_MS);
          }
        } catch (reason) {
          const msg =
            reason instanceof Error ? reason.message : 'Failed to fetch live financial data.';
          errors.push({
            ticker,
            message: msg,
            rateLimited: isRateLimitedMessage(msg),
          });
          if (i < uniqueTickers.length - 1) {
            await sleepMs(BATCH_PACING_DELAY_MS);
          }
        }
      }

      const responsePayload: PeersApiResponse = {
        peers,
        errors,
        fetchedAt: new Date().toISOString(),
      };

      res.json(responsePayload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error fetching peers.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/guidance', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        ticker?: unknown;
        companyName?: unknown;
        ttmSalesCr?: unknown;
        ttmOpmPct?: unknown;
        ttmNetProfitCr?: unknown;
        ttmEps?: unknown;
        latestPrice?: unknown;
        recentQuarters?: unknown;
        latestFyLabel?: unknown;
        refresh?: unknown;
      };

      if (typeof body?.ticker !== 'string') {
        res.status(400).json({ error: 'Ticker is required.' });
        return;
      }

      const ticker = sanitizeTicker(body.ticker);
      if (!ticker) {
        res.status(400).json({ error: 'Invalid ticker symbol.' });
        return;
      }

      const bypassCache = body.refresh === true;
      if (!bypassCache) {
        const cached = getCached(guidanceCache, ticker);
        if (cached) {
          res.json(cached);
          return;
        }
      }

      const recentQuarters = Array.isArray(body.recentQuarters)
        ? body.recentQuarters
            .slice(-4)
            .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
            .map((q) => ({
              period: String(q.period || '').slice(0, 24),
              sales: typeof q.sales === 'number' ? q.sales : null,
              opmPct: typeof q.opmPct === 'number' ? q.opmPct : null,
              netProfit: typeof q.netProfit === 'number' ? q.netProfit : null,
              eps: typeof q.eps === 'number' ? q.eps : null,
            }))
            .filter((q) => q.period.length > 0)
        : undefined;

      const guidance = await extractManagementGuidance({
        ticker,
        companyName: typeof body.companyName === 'string' ? body.companyName : ticker,
        ttmSalesCr: typeof body.ttmSalesCr === 'number' ? body.ttmSalesCr : null,
        ttmOpmPct: typeof body.ttmOpmPct === 'number' ? body.ttmOpmPct : null,
        ttmNetProfitCr: typeof body.ttmNetProfitCr === 'number' ? body.ttmNetProfitCr : null,
        ttmEps: typeof body.ttmEps === 'number' ? body.ttmEps : null,
        latestPrice: typeof body.latestPrice === 'number' ? body.latestPrice : null,
        recentQuarters,
        latestFyLabel: typeof body.latestFyLabel === 'string' ? body.latestFyLabel.slice(0, 24) : null,
      });

      setCached(guidanceCache, ticker, guidance, GUIDANCE_CACHE_TTL_MS);
      res.json(guidance);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to extract management guidance right now.';
      const status =
        msg.includes('GEMINI_API_KEY') || msg.includes('PERMISSION_DENIED') ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // Screener.in /market/ industry directory (public page, cached 30m in memory)
  app.get('/api/screener/market', async (req: Request, res: Response) => {
    try {
      const bypassCache = req.query.refresh === 'true';
      if (!bypassCache) {
        const cached = getCached(marketDirectoryCache, 'directory');
        if (cached) {
          res.json({ ...cached, fromCache: true });
          return;
        }
      }

      await acquireUpstreamPacingSlot();
      const directory = await fetchScreenerMarketDirectory();
      setCached(marketDirectoryCache, 'directory', directory, MARKET_DIRECTORY_CACHE_TTL_MS);
      res.json(directory);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to load Screener.in industry directory right now.';
      const rateLimited = isRateLimitedMessage(msg);
      res.status(rateLimited ? 429 : 502).json({ error: msg, rateLimited });
    }
  });

  // Screener.in /market/<industry>/ company listing (strict SSRF allowlist on path/URL)
  app.get('/api/screener/market/industry', async (req: Request, res: Response) => {
    try {
      const rawTarget =
        typeof req.query.url === 'string' && req.query.url.trim()
          ? req.query.url
          : typeof req.query.path === 'string'
            ? req.query.path
            : '';

      let validated;
      try {
        validated = validateScreenerMarketPath(rawTarget, req.query.page);
      } catch (validationErr) {
        res.status(400).json({
          error:
            validationErr instanceof Error
              ? validationErr.message
              : 'Invalid Screener.in market path.',
        });
        return;
      }

      if (validated.path === '/market/') {
        res.status(400).json({
          error: 'Select a specific Screener.in industry path under /market/.',
        });
        return;
      }

      const bypassCache = req.query.refresh === 'true';
      const cacheKey = `${validated.path}:p${validated.page}`;
      if (!bypassCache) {
        const cached = getCached(marketIndustryCache, cacheKey);
        if (cached) {
          res.json({ ...cached, fromCache: true });
          return;
        }
      }

      await acquireUpstreamPacingSlot();
      const detail = await fetchScreenerIndustryCompanies(validated.path, validated.page);
      setCached(marketIndustryCache, cacheKey, detail, MARKET_INDUSTRY_CACHE_TTL_MS);
      res.json(detail);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to load companies for this Screener.in industry.';
      const rateLimited = isRateLimitedMessage(msg);
      res.status(rateLimited ? 429 : 502).json({ error: msg, rateLimited });
    }
  });

  // Offline saved Screener.in /market/ HTML upload parser (directory or industry table)
  app.post('/api/screener/market/import-html', (req: Request, res: Response) => {
    try {
      const body = req.body as { html?: unknown; fileName?: unknown };
      if (typeof body?.html !== 'string' || body.html.trim().length < 200) {
        res.status(400).json({
          error: 'Upload a complete saved Screener.in /market/ or industry HTML page.',
        });
        return;
      }

      const rawLabel =
        typeof body.fileName === 'string' && body.fileName.trim()
          ? body.fileName
              .replace(/\.html?$/i, '')
              .replace(/[^A-Za-z0-9_-]+/g, '-')
              .slice(0, 48)
          : 'uploaded';

      const parsed = parseUploadedScreenerMarketHtml(body.html, `/market/uploaded/${rawLabel}/`);
      res.json(parsed);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to parse the uploaded Screener.in market HTML page.';
      res.status(400).json({ error: msg });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PeerPace server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
