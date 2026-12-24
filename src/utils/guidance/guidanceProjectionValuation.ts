import type {
  CompanyPeerData,
  ForwardValuationHorizon,
  ManagementGuidance,
  PeerForwardValuationSummary,
  ProjectedPeriodColumn,
} from '../../types/financial.ts';
import {
  computeTrailingEvEbitda,
  getLatestBorrowingsCr,
  isBankOrFinancePeer,
} from '../valuation.ts';
import { ROUND2 } from './guidanceMeta.ts';
import { computeForwardValuationHorizon } from './guidanceProjectionHelpers.ts';

/**
 * Computes Forward P/E and Forward EV/EBITDA multiples per guided forward FY horizon
 * using current Market Cap / CMP + Latest Borrowings (or guided debt) and cascading
 * forward projections derived from management guidance.
 */
export function buildPeerForwardValuationSummary(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
  projectedColumns: ProjectedPeriodColumn[],
): PeerForwardValuationSummary {
  const isBank = isBankOrFinancePeer(peer);
  const trailingEvEbitda = computeTrailingEvEbitda(peer);
  const mcapCr =
    peer.screener.topRatios.marketCapCr !== null &&
    Number.isFinite(peer.screener.topRatios.marketCapCr) &&
    peer.screener.topRatios.marketCapCr > 0
      ? peer.screener.topRatios.marketCapCr
      : null;
  const currentPrice =
    peer.latestPrice !== null && Number.isFinite(peer.latestPrice) && peer.latestPrice > 0
      ? peer.latestPrice
      : peer.screener.topRatios.currentPrice !== null &&
          Number.isFinite(peer.screener.topRatios.currentPrice) &&
          peer.screener.topRatios.currentPrice > 0
        ? peer.screener.topRatios.currentPrice
        : null;
  const latestBorrowings = getLatestBorrowingsCr(peer);
  const enterpriseValueCr =
    !isBank && mcapCr !== null ? ROUND2(mcapCr + Math.max(0, latestBorrowings ?? 0)) : null;

  if (projectedColumns.length === 0) {
    return {
      horizonLabel: null,
      forwardPe: null,
      forwardEvEbitda: null,
      trailingEvEbitda,
      marketCapCr: mcapCr,
      enterpriseValueCr,
      horizons: [],
    };
  }

  const allEntries = guidance?.entries ?? [];
  const horizons: ForwardValuationHorizon[] = projectedColumns.map((col) =>
    computeForwardValuationHorizon({
      peer,
      col,
      allEntries,
      isBank,
      mcapCr,
      currentPrice,
      latestBorrowings,
    }),
  );

  const primaryHorizon =
    horizons.find((h) => h.forwardPe !== null || h.forwardEvEbitda !== null) ?? horizons[0] ?? null;

  return {
    horizonLabel: primaryHorizon?.horizonLabel ?? null,
    forwardPe: primaryHorizon?.forwardPe ?? null,
    forwardEvEbitda: primaryHorizon?.forwardEvEbitda ?? null,
    trailingEvEbitda,
    marketCapCr: mcapCr,
    enterpriseValueCr,
    horizons,
  };
}
