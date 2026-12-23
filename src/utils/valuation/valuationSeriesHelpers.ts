import type { CompanyPeerData } from '../../types/financial.ts';
import {
  findRowByKeywords,
  lookupLatestAtOrBefore,
  type DatedPoint,
} from './tableHelpers.ts';
import { applyReportingLag, parsePeriodEndMs } from './timelineAndZoom.ts';

export function buildSplitAdjustedSharesLookup(
  peer: CompanyPeerData,
  reportingLagDays: number,
): (effectiveMs: number) => number | null {
  const latestPrice = peer.screener.topRatios.currentPrice ?? peer.latestPrice;
  const mcapCr = peer.screener.topRatios.marketCapCr;
  let anchorSharesCr =
    mcapCr !== null && mcapCr > 0 && latestPrice !== null && latestPrice > 0
      ? mcapCr / latestPrice
      : null;

  const pl = peer.screener.profitLoss;
  const npRow = findRowByKeywords(pl, ['net profit']);
  const epsRow = findRowByKeywords(pl, ['eps in rs', 'eps']);
  const rawAnnualShares: DatedPoint[] = [];

  if (npRow && epsRow) {
    for (let i = 0; i < pl.columns.length; i++) {
      const col = pl.columns[i].trim();
      const periodMs = parsePeriodEndMs(col);
      const np = npRow.values[i];
      const eps = epsRow.values[i];
      if (
        periodMs !== null &&
        typeof np === 'number' &&
        typeof eps === 'number' &&
        np >= 5 &&
        eps >= 0.5
      ) {
        const implied = np / eps;
        if (Number.isFinite(implied) && implied > 0) {
          rawAnnualShares.push({
            effectiveMs: applyReportingLag(periodMs, reportingLagDays),
            value: implied,
            periodLabel: col.replace(/\s*\([^)]*\)$/, '').trim(),
          });
        }
      }
    }
    rawAnnualShares.sort((a, b) => a.effectiveMs - b.effectiveMs);
  }

  if (anchorSharesCr === null && rawAnnualShares.length > 0) {
    anchorSharesCr = rawAnnualShares[rawAnnualShares.length - 1].value;
  }

  if (anchorSharesCr === null || anchorSharesCr <= 0) {
    return () => null;
  }

  const minBound = anchorSharesCr * 0.35;
  const maxBound = anchorSharesCr * 2.5;
  const filteredAnnualShares = rawAnnualShares.filter(
    (pt) => pt.value >= minBound && pt.value <= maxBound,
  );

  return (effectiveMs: number) => {
    const hist = lookupLatestAtOrBefore(filteredAnnualShares, effectiveMs);
    return hist ?? filteredAnnualShares[0]?.value ?? anchorSharesCr;
  };
}

export function buildBookEquitySeries(
  peer: CompanyPeerData,
  reportingLagDays: number,
  annualOnly: boolean,
): DatedPoint[] {
  const bs = peer.screener.balanceSheet;
  const eqRow = findRowByKeywords(bs, ['equity capital', 'share capital']);
  const resRow = findRowByKeywords(bs, ['reserves']);
  if (!eqRow && !resRow) return [];

  const hasMarColumn = bs.columns.some((c) => /^mar\s+\d{4}/i.test(c.trim()));
  const points: DatedPoint[] = [];

  for (let i = 0; i < bs.columns.length; i++) {
    const rawCol = bs.columns[i].trim();
    const periodMs = parsePeriodEndMs(rawCol);
    if (periodMs === null) continue;
    if (annualOnly && hasMarColumn && !/^mar\s+\d{4}/i.test(rawCol)) continue;

    const eqVal = eqRow?.values[i] ?? null;
    const resVal = resRow?.values[i] ?? null;
    if (eqVal === null && resVal === null) continue;

    const bookEquity = (eqVal ?? 0) + (resVal ?? 0);
    if (Number.isFinite(bookEquity) && bookEquity > 0) {
      points.push({
        effectiveMs: applyReportingLag(periodMs, reportingLagDays),
        value: Math.round(bookEquity * 100) / 100,
        periodLabel: rawCol.replace(/\s*\([^)]*\)$/, '').trim(),
      });
    }
  }

  points.sort((a, b) => a.effectiveMs - b.effectiveMs);
  return points;
}
