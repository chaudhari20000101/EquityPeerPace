import type {
  CompanyPeerData,
  GuidanceArchiveSnapshot,
  ManagementGuidance,
  RefetchScope,
} from '../src/types/financial.ts';
import type { WorkspaceRepository } from './db/repository.ts';
import {
  extractManagementGuidance,
  type GuidanceRequestContext,
} from './guidanceService.ts';
import { fetchScreenerCompanyData } from './screenerParser.ts';
import { fetchWeeklyPricesWithFallback } from './yahooFinance.ts';

const UPSTREAM_MIN_SPACING_MS = 1200;
const REFETCH_COOLDOWN_MS = 12_000; // Deduplicates accidental double-clicks / bursts

export interface RefetchStockOutcome {
  ticker: string;
  scope: RefetchScope;
  peer?: CompanyPeerData;
  guidance?: ManagementGuidance;
  archivedSnapshot?: GuidanceArchiveSnapshot | null;
  warning?: string;
  skippedCooldown?: boolean;
  fetchedAt: string;
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isWithinCooldown(isoTimestamp: string | null | undefined, nowMs: number): boolean {
  if (!isoTimestamp) return false;
  const parsed = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsed)) return false;
  return nowMs - parsed < REFETCH_COOLDOWN_MS;
}

export class SharedStockService {
  private readonly repo: WorkspaceRepository;
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private pacingTail: Promise<void> = Promise.resolve();
  private lastUpstreamStartMs = 0;

  constructor(repo: WorkspaceRepository) {
    this.repo = repo;
  }

  acquireUpstreamPacingSlot(): Promise<void> {
    const nextSlot = this.pacingTail.then(async () => {
      const elapsed = Date.now() - this.lastUpstreamStartMs;
      if (this.lastUpstreamStartMs > 0 && elapsed < UPSTREAM_MIN_SPACING_MS) {
        await sleepMs(UPSTREAM_MIN_SPACING_MS - elapsed);
      }
      this.lastUpstreamStartMs = Date.now();
    });
    this.pacingTail = nextSlot.catch(() => {});
    return nextSlot;
  }

  /**
   * Coalesces concurrent requests for the exact same upstream key so multiple callers
   * share one single upstream fetch instead of hitting Screener/Yahoo/Gemini repeatedly.
   */
  coalesce<T>(key: string, task: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) return existing;

    const promise = task().finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    return promise;
  }

  /**
   * Reads a stock strictly from the shared database (zero external hits).
   */
  async getCachedPeer(ticker: string): Promise<CompanyPeerData | null> {
    return this.repo.getStock(ticker);
  }

  /**
   * Refetches ONLY Screener.in fundamentals and replaces fundamentals atomically on success.
   * Preserves existing weekly prices and `pricesFetchedAt`. On failure, preserves existing DB row.
   */
  async refetchFundamentals(ticker: string): Promise<RefetchStockOutcome> {
    const cleanTicker = ticker.toUpperCase();
    return this.coalesce(`fundamentals:${cleanTicker}`, async () => {
      const existing = await this.repo.getStock(cleanTicker);
      if (existing && isWithinCooldown(existing.fundamentalsFetchedAt, Date.now())) {
        return {
          ticker: cleanTicker,
          scope: 'fundamentals',
          peer: existing,
          skippedCooldown: true,
          fetchedAt: existing.fundamentalsFetchedAt ?? existing.fetchedAt,
        };
      }

      await this.acquireUpstreamPacingSlot();
      try {
        const screener = await fetchScreenerCompanyData(cleanTicker);
        const nowIso = new Date().toISOString();
        const peer = await this.repo.updateStockFundamentals(cleanTicker, screener, {
          dataSource: 'live',
          fetchedAt: nowIso,
        });
        return {
          ticker: cleanTicker,
          scope: 'fundamentals',
          peer,
          fetchedAt: nowIso,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to fetch Screener fundamentals.';
        await this.repo.recordStockFetchError(cleanTicker, msg);
        throw err;
      }
    });
  }

  /**
   * Refetches ONLY weekly prices (Yahoo -> Moneycontrol -> Groww) and replaces prices atomically
   * on success. Preserves Screener fundamentals and `fundamentalsFetchedAt`.
   */
  async refetchPrices(
    ticker: string,
    range: '1y' | '3y' | '5y' | '10y' = '5y',
  ): Promise<RefetchStockOutcome> {
    const cleanTicker = ticker.toUpperCase();
    return this.coalesce(`prices:${cleanTicker}`, async () => {
      const existing = await this.repo.getStock(cleanTicker);
      if (!existing) {
        throw new Error(
          `${cleanTicker} is not in the database yet. Fetch Fundamentals or Fetch All first.`,
        );
      }

      if (isWithinCooldown(existing.pricesFetchedAt, Date.now())) {
        return {
          ticker: cleanTicker,
          scope: 'prices',
          peer: existing,
          skippedCooldown: true,
          fetchedAt: existing.pricesFetchedAt ?? existing.fetchedAt,
        };
      }

      await this.acquireUpstreamPacingSlot();
      try {
        const prices = await fetchWeeklyPricesWithFallback(cleanTicker, range);
        const nowIso = new Date().toISOString();
        const priceSourceLabel =
          prices.priceSource === 'moneycontrol'
            ? 'Moneycontrol backup'
            : prices.priceSource === 'groww'
              ? 'Groww backup'
              : 'Yahoo Finance';

        const updated = await this.repo.updateStockPrices(cleanTicker, {
          yahooSymbol: prices.yahooSymbol,
          latestPrice: prices.latestPrice,
          dayChangePct: prices.dayChangePct,
          currency: prices.currency,
          weeklyPrices: prices.weeklyPrices,
          priceSource: prices.weeklyPrices.length > 0 ? prices.priceSource : 'unavailable',
          sourceNote:
            prices.priceSource !== 'yahoo'
              ? `Live Screener fundamentals · Weekly prices via ${priceSourceLabel}`
              : undefined,
          fetchedAt: nowIso,
        });

        if (!updated) {
          throw new Error(`Unable to update prices for ${cleanTicker}.`);
        }

        return {
          ticker: cleanTicker,
          scope: 'prices',
          peer: updated,
          fetchedAt: nowIso,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to fetch weekly prices.';
        await this.repo.recordStockFetchError(cleanTicker, msg);
        throw err;
      }
    });
  }

  /**
   * Fetches both Screener fundamentals + weekly prices (used for first-time stock fetch or "Refetch All").
   * Atomic replace-on-success: if Screener fails, existing DB data stays untouched;
   * if Screener succeeds but prices fail, existing weekly prices are preserved when present.
   */
  async fetchAndStoreStockAll(
    ticker: string,
    range: '1y' | '3y' | '5y' | '10y' = '5y',
  ): Promise<RefetchStockOutcome> {
    const cleanTicker = ticker.toUpperCase();
    return this.coalesce(`all:${cleanTicker}`, async () => {
      const existing = await this.repo.getStock(cleanTicker);
      if (
        existing &&
        isWithinCooldown(existing.fundamentalsFetchedAt, Date.now()) &&
        isWithinCooldown(existing.pricesFetchedAt, Date.now())
      ) {
        return {
          ticker: cleanTicker,
          scope: 'all',
          peer: existing,
          skippedCooldown: true,
          fetchedAt: existing.fetchedAt,
        };
      }

      await this.acquireUpstreamPacingSlot();
      const screenerPromise = fetchScreenerCompanyData(cleanTicker);
      const pricePromise = sleepMs(150).then(() =>
        fetchWeeklyPricesWithFallback(cleanTicker, range),
      );

      const [screenerSettled, priceSettled] = await Promise.allSettled([
        screenerPromise,
        pricePromise,
      ]);

      if (screenerSettled.status === 'rejected') {
        const msg =
          screenerSettled.reason instanceof Error
            ? screenerSettled.reason.message
            : 'Failed to fetch Screener fundamentals.';
        await this.repo.recordStockFetchError(cleanTicker, msg);
        throw screenerSettled.reason;
      }

      const screener = screenerSettled.value;
      const nowIso = new Date().toISOString();

      if (priceSettled.status === 'fulfilled') {
        const prices = priceSettled.value;
        const companyName = screener.companyName || prices.companyName || cleanTicker;
        const latestPrice = prices.latestPrice ?? screener.topRatios.currentPrice;
        const priceSourceLabel =
          prices.priceSource === 'moneycontrol'
            ? 'Moneycontrol backup'
            : prices.priceSource === 'groww'
              ? 'Groww backup'
              : 'Yahoo Finance';

        const stored = await this.repo.upsertStock({
          ticker: cleanTicker,
          yahooSymbol: prices.yahooSymbol,
          companyName,
          latestPrice,
          dayChangePct: prices.dayChangePct,
          currency: prices.currency,
          weeklyPrices: prices.weeklyPrices,
          screener,
          fetchedAt: nowIso,
          fundamentalsFetchedAt: nowIso,
          pricesFetchedAt: prices.weeklyPrices.length > 0 ? nowIso : existing?.pricesFetchedAt ?? null,
          dataSource: 'live',
          priceHistoryStatus: prices.weeklyPrices.length > 0 ? 'live' : 'unavailable',
          priceSource: prices.weeklyPrices.length > 0 ? prices.priceSource : 'unavailable',
          ...(prices.priceSource !== 'yahoo'
            ? { sourceNote: `Live Screener fundamentals · Weekly prices via ${priceSourceLabel}` }
            : {}),
        });

        return {
          ticker: cleanTicker,
          scope: 'all',
          peer: stored,
          fetchedAt: nowIso,
        };
      }

      // Screener succeeded, live price feeds failed -> preserve previous weeklyPrices if any!
      const preservedPrices = existing?.weeklyPrices ?? [];
      const preservedPriceSource =
        preservedPrices.length > 0 ? existing?.priceSource ?? 'yahoo' : 'unavailable';
      const warning = `${cleanTicker}: Screener fundamentals updated, but live price feeds (Yahoo, Moneycontrol, Groww) were unavailable.${
        preservedPrices.length > 0 ? ' Previous cached weekly prices were preserved.' : ''
      }`;

      const stored = await this.repo.upsertStock({
        ticker: cleanTicker,
        yahooSymbol: existing?.yahooSymbol || `${cleanTicker}.NS`,
        companyName: screener.companyName || existing?.companyName || cleanTicker,
        latestPrice:
          preservedPrices.length > 0
            ? existing?.latestPrice ?? screener.topRatios.currentPrice
            : screener.topRatios.currentPrice,
        dayChangePct: existing?.dayChangePct ?? null,
        currency: existing?.currency || 'INR',
        weeklyPrices: preservedPrices,
        screener,
        fetchedAt: nowIso,
        fundamentalsFetchedAt: nowIso,
        pricesFetchedAt: existing?.pricesFetchedAt ?? null,
        dataSource: 'live',
        priceHistoryStatus: preservedPrices.length > 0 ? 'live' : 'unavailable',
        priceSource: preservedPriceSource,
        sourceNote: warning,
      });

      return {
        ticker: cleanTicker,
        scope: 'all',
        peer: stored,
        warning,
        fetchedAt: nowIso,
      };
    });
  }

  /**
   * Refetches AI management guidance via Gemini, archives the previous AI snapshot first,
   * and preserves all manual & document entries untouched.
   */
  async refetchGuidance(context: GuidanceRequestContext): Promise<RefetchStockOutcome> {
    const cleanTicker = context.ticker.toUpperCase();
    return this.coalesce(`guidance:${cleanTicker}`, async () => {
      const existing = await this.repo.getGuidance(cleanTicker);
      if (existing && isWithinCooldown(existing.aiFetchedAt, Date.now())) {
        return {
          ticker: cleanTicker,
          scope: 'guidance',
          guidance: existing,
          skippedCooldown: true,
          fetchedAt: existing.aiFetchedAt ?? existing.extractedAt,
        };
      }

      const freshAi = await extractManagementGuidance({
        ...context,
        ticker: cleanTicker,
      });

      const { guidance, archivedSnapshot } = await this.repo.replaceAiGuidanceWithArchive(
        cleanTicker,
        freshAi,
      );

      return {
        ticker: cleanTicker,
        scope: 'guidance',
        guidance,
        archivedSnapshot,
        fetchedAt: guidance.aiFetchedAt ?? guidance.extractedAt,
      };
    });
  }
}
