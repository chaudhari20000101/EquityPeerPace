import type {
  CompanyPeerData,
  GuidancePeriodEntry,
  ProjectedRangeValue,
} from '../../types/financial.ts';
import { ROUND2 } from './guidanceMeta.ts';
import { resolveEntryToAbsoluteRange } from './guidanceScoring.ts';

export function resolveProjectedNetProfitAndEps(params: {
  peer: CompanyPeerData;
  allEntries: GuidancePeriodEntry[];
  patEntry: GuidancePeriodEntry | null;
  epsEntry: GuidancePeriodEntry | null;
  prevOpRange: ProjectedRangeValue;
  prevNpRange: ProjectedRangeValue;
  prevEpsRange: ProjectedRangeValue;
  operatingProfit: ProjectedRangeValue;
}): { netProfit: ProjectedRangeValue; eps: ProjectedRangeValue } {
  const {
    peer,
    allEntries,
    patEntry,
    epsEntry,
    prevOpRange,
    prevNpRange,
    prevEpsRange,
    operatingProfit,
  } = params;
  const emptyRange = (): ProjectedRangeValue => ({ low: null, mid: null, high: null });

  let netProfit: ProjectedRangeValue = emptyRange();
  if (patEntry) {
    if (patEntry.valueType === 'growth_pct' && prevNpRange.mid !== null) {
      const baseL = prevNpRange.low ?? prevNpRange.mid;
      const baseH = prevNpRange.high ?? prevNpRange.mid;
      netProfit = {
        low: Math.round(baseL * (1 + patEntry.currentRange.low / 100)),
        mid: Math.round(prevNpRange.mid * (1 + patEntry.currentRange.mid / 100)),
        high: Math.round(baseH * (1 + patEntry.currentRange.high / 100)),
      };
    } else {
      const resolved = resolveEntryToAbsoluteRange(peer, patEntry, allEntries);
      if (resolved) {
        netProfit = {
          low: Math.round(resolved.low),
          mid: Math.round(resolved.mid),
          high: Math.round(resolved.high),
        };
      }
    }
  } else if (
    prevNpRange.mid !== null &&
    prevOpRange.mid !== null &&
    prevOpRange.mid > 0 &&
    operatingProfit.mid !== null
  ) {
    const ratioL =
      operatingProfit.low !== null && prevOpRange.low && prevOpRange.low > 0
        ? operatingProfit.low / prevOpRange.low
        : operatingProfit.mid / prevOpRange.mid;
    const ratioM = operatingProfit.mid / prevOpRange.mid;
    const ratioH =
      operatingProfit.high !== null && prevOpRange.high && prevOpRange.high > 0
        ? operatingProfit.high / prevOpRange.high
        : operatingProfit.mid / prevOpRange.mid;
    netProfit = {
      low: Math.round((prevNpRange.low ?? prevNpRange.mid) * ratioL),
      mid: Math.round(prevNpRange.mid * ratioM),
      high: Math.round((prevNpRange.high ?? prevNpRange.mid) * ratioH),
    };
  }

  let eps: ProjectedRangeValue = emptyRange();
  if (epsEntry) {
    if (epsEntry.valueType === 'growth_pct' && prevEpsRange.mid !== null) {
      eps = {
        low: ROUND2((prevEpsRange.low ?? prevEpsRange.mid) * (1 + epsEntry.currentRange.low / 100)),
        mid: ROUND2(prevEpsRange.mid * (1 + epsEntry.currentRange.mid / 100)),
        high: ROUND2(
          (prevEpsRange.high ?? prevEpsRange.mid) * (1 + epsEntry.currentRange.high / 100),
        ),
      };
    } else {
      const resolved = resolveEntryToAbsoluteRange(peer, epsEntry, allEntries);
      if (resolved) {
        eps = {
          low: ROUND2(resolved.low),
          mid: ROUND2(resolved.mid),
          high: ROUND2(resolved.high),
        };
      }
    }
  } else if (
    prevEpsRange.mid !== null &&
    prevNpRange.mid !== null &&
    prevNpRange.mid !== 0 &&
    netProfit.mid !== null
  ) {
    eps = {
      low:
        netProfit.low !== null
          ? ROUND2(
              (prevEpsRange.low ?? prevEpsRange.mid) *
                (netProfit.low / (prevNpRange.low || prevNpRange.mid)),
            )
          : null,
      mid: ROUND2(prevEpsRange.mid * (netProfit.mid / prevNpRange.mid)),
      high:
        netProfit.high !== null
          ? ROUND2(
              (prevEpsRange.high ?? prevEpsRange.mid) *
                (netProfit.high / (prevNpRange.high || prevNpRange.mid)),
            )
          : null,
    };
  }

  return { netProfit, eps };
}
