import type {
  CompanyPeerData,
  ImportPriceCsvResponse,
  PeerFetchError,
} from '../../types/financial.ts';
import { orderPeersByTickers } from '../../utils/appWorkspaceHelpers.ts';

export function applyPriceCsvToPeers(
  peers: CompanyPeerData[],
  result: ImportPriceCsvResponse,
): { nextPeers: CompanyPeerData[]; updatedPeer: CompanyPeerData | undefined; message: string } {
  const nextPeers = peers.map((peer) => {
    if (peer.ticker !== result.ticker) return peer;
    return {
      ...peer,
      weeklyPrices: result.weeklyPrices,
      latestPrice: result.latestPrice ?? peer.latestPrice,
      priceHistoryStatus: 'live' as const,
      priceSource: 'csv' as const,
      sourceNote: `Weekly prices imported from CSV (${result.dateRangeLabel})`,
    };
  });
  const updatedPeer = nextPeers.find((p) => p.ticker === result.ticker);
  const message = `Imported ${result.weeklyPrices.length} weekly price bars for ${result.ticker} from CSV (${result.dateRangeLabel}) and saved locally.`;
  return { nextPeers, updatedPeer, message };
}

export function mergeHtmlImportPeers(
  existingTickers: string[],
  existingPeers: CompanyPeerData[],
  result: { peers: CompanyPeerData[]; warnings: string[]; errors: PeerFetchError[] },
): {
  importedTickers: string[];
  mergedTickers: string[];
  allowedSet: Set<string>;
  nextPeers: CompanyPeerData[];
  notice: { kind: 'success' | 'warning'; message: string };
} {
  const importedTickers = result.peers.map((p) => p.ticker);
  const mergedTickers = Array.from(new Set([...existingTickers, ...importedTickers]));
  const allowedSet = new Set(mergedTickers);

  const byTicker = new Map<string, CompanyPeerData>();
  for (const existing of existingPeers) {
    if (allowedSet.has(existing.ticker)) {
      byTicker.set(existing.ticker, existing);
    }
  }
  for (const imported of result.peers) {
    if (allowedSet.has(imported.ticker)) {
      byTicker.set(imported.ticker, imported);
    }
  }

  const nextPeers = orderPeersByTickers(Array.from(byTicker.values()), mergedTickers);

  const screenerOnlyTickers = result.peers
    .filter((p) => p.priceHistoryStatus === 'unavailable')
    .map((p) => p.ticker);
  const withPricesTickers = result.peers
    .filter((p) => p.priceHistoryStatus !== 'unavailable')
    .map((p) => p.ticker);

  let notice: { kind: 'success' | 'warning'; message: string };
  if (screenerOnlyTickers.length > 0 || result.warnings.length > 0) {
    const parts: string[] = [];
    if (withPricesTickers.length > 0) {
      parts.push(
        `Imported ${withPricesTickers.join(', ')} from saved Screener HTML with live weekly prices.`,
      );
    }
    if (screenerOnlyTickers.length > 0) {
      parts.push(
        `Imported ${screenerOnlyTickers.join(', ')} in Screener-only fundamentals mode (live weekly prices unavailable — use Price CSV to add prices).`,
      );
    }
    notice = {
      kind: 'warning',
      message: parts.join(' ') || result.warnings.join(' '),
    };
  } else {
    notice = {
      kind: 'success',
      message: `Imported ${importedTickers.join(', ')} from saved Screener.in HTML with live 5Y weekly prices.`,
    };
  }

  return { importedTickers, mergedTickers, allowedSet, nextPeers, notice };
}

export function formatWorkspaceLoadSummary(parsed: {
  peerCount: number;
  savedListCount: number;
  guidanceCount: number;
}): string {
  const parts: string[] = [];
  if (parsed.peerCount > 0) {
    parts.push(`${parsed.peerCount} ${parsed.peerCount === 1 ? 'stock' : 'stocks'}`);
  }
  if (parsed.savedListCount > 0) {
    parts.push(
      `${parsed.savedListCount} saved peer ${parsed.savedListCount === 1 ? 'list' : 'lists'}`,
    );
  }
  if (parsed.guidanceCount > 0) {
    parts.push(
      `${parsed.guidanceCount} guidance ${parsed.guidanceCount === 1 ? 'record' : 'records'}`,
    );
  }
  return `Loaded EquityPeerPace workspace: ${parts.join(', ')} saved locally.`;
}
