import type {
  CompanyPeerData,
  ForwardValuationHorizon,
  ForwardValuationRange,
  GuidancePeriodEntry,
  ManagementGuidance,
  ProjectedPeriodColumn,
} from '../../types/financial.ts';
import { ROUND1, ROUND2, normalizeGuidanceRange } from './guidanceMeta.ts';
import { resolveEntryToAbsoluteRange, resolveGuidancePeriodDate } from './guidanceScoring.ts';

/**
 * Builds synthetic forward yearly entries from legacy top-level guidance targets
 * when structured yearly entries are absent.
 */
export function buildLegacyForwardEntries(
  guidance: ManagementGuidance,
): { horizonLabel: string; periodEndDate: string; entries: GuidancePeriodEntry[] } | null {
  const t = guidance.targets;
  const hasAnyTarget =
    t.salesGrowthPct !== null ||
    t.opmPct !== null ||
    t.netProfitGrowthPct !== null ||
    t.epsTarget !== null;
  if (!hasAnyTarget) return null;

  const horizonLabel = guidance.horizonLabel || 'FY27E';
  const fallbackDate = resolveGuidancePeriodDate(horizonLabel, 'yearly');
  const entries: GuidancePeriodEntry[] = [];

  if (t.salesGrowthPct !== null) {
    entries.push({
      id: 'legacy-sales',
      metric: 'sales',
      frequency: 'yearly',
      periodLabel: horizonLabel,
      periodEndDate: fallbackDate,
      valueType: 'growth_pct',
      currentRange: normalizeGuidanceRange(t.salesGrowthPct, t.salesGrowthPct),
      isHistorical: false,
      derivedFromDriverIds: [],
      revisions: [],
    });
  }
  if (t.opmPct !== null) {
    entries.push({
      id: 'legacy-opm',
      metric: 'opm',
      frequency: 'yearly',
      periodLabel: horizonLabel,
      periodEndDate: fallbackDate,
      valueType: 'margin_pct',
      currentRange: normalizeGuidanceRange(t.opmPct, t.opmPct),
      isHistorical: false,
      derivedFromDriverIds: [],
      revisions: [],
    });
  }
  if (t.netProfitGrowthPct !== null) {
    entries.push({
      id: 'legacy-pat',
      metric: 'net_profit',
      frequency: 'yearly',
      periodLabel: horizonLabel,
      periodEndDate: fallbackDate,
      valueType: 'growth_pct',
      currentRange: normalizeGuidanceRange(t.netProfitGrowthPct, t.netProfitGrowthPct),
      isHistorical: false,
      derivedFromDriverIds: [],
      revisions: [],
    });
  }
  if (t.epsTarget !== null) {
    entries.push({
      id: 'legacy-eps',
      metric: 'eps',
      frequency: 'yearly',
      periodLabel: horizonLabel,
      periodEndDate: fallbackDate,
      valueType: 'eps_inr',
      currentRange: normalizeGuidanceRange(t.epsTarget, t.epsTarget),
      isHistorical: false,
      derivedFromDriverIds: [],
      revisions: [],
    });
  }

  return { horizonLabel, periodEndDate: fallbackDate, entries };
}

export function normalizeMultipleRange(
  rawA: number | null,
  rawMid: number | null,
  rawB: number | null,
  maxValid: number,
): ForwardValuationRange | null {
  if (rawMid === null || !Number.isFinite(rawMid) || rawMid <= 0 || rawMid > maxValid) {
    return null;
  }
  const candidates = [rawA, rawMid, rawB].filter(
    (v): v is number => v !== null && Number.isFinite(v) && v > 0 && v <= maxValid,
  );
  return {
    low: ROUND2(Math.min(...candidates, rawMid)),
    mid: ROUND2(rawMid),
    high: ROUND2(Math.max(...candidates, rawMid)),
  };
}

export function computeForwardValuationHorizon(params: {
  peer: CompanyPeerData;
  col: ProjectedPeriodColumn;
  allEntries: GuidancePeriodEntry[];
  isBank: boolean;
  mcapCr: number | null;
  currentPrice: number | null;
  latestBorrowings: number | null;
}): ForwardValuationHorizon {
  const { peer, col, allEntries, isBank, mcapCr, currentPrice, latestBorrowings } = params;

  // 1) Forward P/E: prefer Price / Guided EPS; fallback to Market Cap / Guided PAT
  let forwardPe: ForwardValuationRange | null = null;
  let peBasis = '';

  if (currentPrice !== null && col.eps.mid !== null && col.eps.mid > 0.05) {
    const midPe = currentPrice / col.eps.mid;
    const fromHighEps =
      col.eps.high !== null && col.eps.high > 0.05 ? currentPrice / col.eps.high : midPe;
    const fromLowEps =
      col.eps.low !== null && col.eps.low > 0.05 ? currentPrice / col.eps.low : midPe;
    forwardPe = normalizeMultipleRange(fromHighEps, midPe, fromLowEps, 500);
    if (forwardPe) {
      peBasis = `CMP ₹${ROUND1(currentPrice)} ÷ ${col.horizonLabel} EPS ₹${ROUND1(col.eps.mid)}`;
    }
  } else if (mcapCr !== null && col.netProfit.mid !== null && col.netProfit.mid > 0.5) {
    const midPe = mcapCr / col.netProfit.mid;
    const fromHighPat =
      col.netProfit.high !== null && col.netProfit.high > 0.5
        ? mcapCr / col.netProfit.high
        : midPe;
    const fromLowPat =
      col.netProfit.low !== null && col.netProfit.low > 0.5
        ? mcapCr / col.netProfit.low
        : midPe;
    forwardPe = normalizeMultipleRange(fromHighPat, midPe, fromLowPat, 500);
    if (forwardPe) {
      peBasis = `MCap ₹${Math.round(mcapCr)} Cr ÷ ${col.horizonLabel} PAT ₹${Math.round(col.netProfit.mid)} Cr`;
    }
  }

  // 2) Forward EV/EBITDA (non-bank peers only)
  let forwardEvEbitda: ForwardValuationRange | null = null;
  let evBasis = '';

  if (!isBank && mcapCr !== null && col.operatingProfit.mid !== null && col.operatingProfit.mid > 0) {
    const debtEntry = allEntries.find(
      (e) =>
        !e.isHistorical &&
        e.metric === 'borrowings' &&
        e.periodLabel.toLowerCase() === col.horizonLabel.toLowerCase(),
    );
    const resolvedDebt = debtEntry
      ? resolveEntryToAbsoluteRange(peer, debtEntry, allEntries)?.mid ?? latestBorrowings ?? 0
      : latestBorrowings ?? 0;
    const horizonEv = Math.max(0, mcapCr + Math.max(0, resolvedDebt));
    const midEv = horizonEv / col.operatingProfit.mid;
    const fromHighEbitda =
      col.operatingProfit.high !== null && col.operatingProfit.high > 0
        ? horizonEv / col.operatingProfit.high
        : midEv;
    const fromLowEbitda =
      col.operatingProfit.low !== null && col.operatingProfit.low > 0
        ? horizonEv / col.operatingProfit.low
        : midEv;
    forwardEvEbitda = normalizeMultipleRange(fromHighEbitda, midEv, fromLowEbitda, 250);
    if (forwardEvEbitda) {
      evBasis = `EV ₹${Math.round(horizonEv)} Cr ÷ ${col.horizonLabel} EBITDA ₹${Math.round(col.operatingProfit.mid)} Cr`;
    }
  }

  const basisNote = [peBasis, evBasis].filter(Boolean).join(' · ') || col.basisNote;

  return {
    horizonLabel: col.horizonLabel,
    periodEndDate: col.periodEndDate,
    forwardPe,
    forwardEvEbitda,
    projectedEpsMid: col.eps.mid,
    projectedNetProfitMid: col.netProfit.mid,
    projectedEbitdaMid: col.operatingProfit.mid,
    basisNote,
  };
}
