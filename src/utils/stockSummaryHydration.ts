import type { CompanyPeerData } from '../types/financial.ts';

/**
 * Returns true when a cached peer object contains full Screener financial tables
 * and price series (as opposed to a lightweight bootstrap catalog summary).
 */
export function isFullCachedPeer(
  peer: CompanyPeerData | null | undefined,
): peer is CompanyPeerData {
  return Boolean(peer && peer.isSummaryOnly !== true);
}

/**
 * Returns the subset of requested tickers that exist in the cache only as lightweight
 * summaries (and therefore need on-demand full hydration from /api/stocks/batch).
 */
export function getSummaryOnlyTickers(
  tickers: string[],
  cache: Record<string, CompanyPeerData>,
): string[] {
  const seen = new Set<string>();
  const needed: string[] = [];
  for (const raw of tickers) {
    const ticker = raw.trim().toUpperCase();
    if (!ticker || seen.has(ticker)) continue;
    seen.add(ticker);
    const cached = cache[ticker];
    if (cached && cached.isSummaryOnly === true) {
      needed.push(ticker);
    }
  }
  return needed;
}

/**
 * Merges browser-local IndexedDB peers with lightweight server bootstrap summaries.
 * - Server DB metadata always wins for freshness and stock catalog membership.
 * - If IndexedDB already holds a FULL peer whose fetchedAt is at least as fresh as
 *   the server summary (including fundamentals & prices timestamps), keep the full peer
 *   in memory so reopening that study needs zero extra round-trips.
 */
export function mergeBootstrapPeersWithLocalCache(
  localPeers: Record<string, CompanyPeerData>,
  serverPeers: Record<string, CompanyPeerData>,
): Record<string, CompanyPeerData> {
  const merged: Record<string, CompanyPeerData> = {};

  for (const [rawTicker, peer] of Object.entries(localPeers)) {
    const ticker = rawTicker.trim().toUpperCase();
    if (!ticker) continue;
    merged[ticker] = peer;
  }

  for (const [rawTicker, serverPeer] of Object.entries(serverPeers)) {
    const ticker = rawTicker.trim().toUpperCase();
    if (!ticker) continue;
    const localPeer = merged[ticker];

    if (serverPeer.isSummaryOnly === true && isFullCachedPeer(localPeer)) {
      const serverTs = Date.parse(serverPeer.fetchedAt || '') || 0;
      const localTs = Date.parse(localPeer.fetchedAt || '') || 0;
      const serverFundTs = Date.parse(serverPeer.fundamentalsFetchedAt || '') || 0;
      const localFundTs = Date.parse(localPeer.fundamentalsFetchedAt || '') || 0;
      const serverPriceTs = Date.parse(serverPeer.pricesFetchedAt || '') || 0;
      const localPriceTs = Date.parse(localPeer.pricesFetchedAt || '') || 0;

      if (localTs >= serverTs && localFundTs >= serverFundTs && localPriceTs >= serverPriceTs) {
        merged[ticker] = localPeer;
        continue;
      }
    }

    merged[ticker] = serverPeer;
  }

  return merged;
}
