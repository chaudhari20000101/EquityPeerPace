import { normalizeWeightShares } from './radarMatrixScoring.ts';
import type {
  PeerRadarMatrixRow,
  RadarMatrixPillarWeights,
} from './radarMatrixTypes.ts';

function csvSafeCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const guarded = needsFormulaGuard && !/^[+-]?\d+(\.\d+)?%?$/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

export function generatePeerRadarMatrixCsv(
  rows: ReadonlyArray<PeerRadarMatrixRow>,
  weights?: RadarMatrixPillarWeights,
): string {
  const shares = weights ? normalizeWeightShares(weights) : null;
  const weightSummary = shares
    ? `Val ${shares.valuation}% / RoCE ${shares.capital_return}% / OPM ${shares.margin_trend}% / Guid ${shares.guidance}%`
    : 'Equal 25/25/25/25';

  const headers = [
    'Ticker',
    'Company',
    'Composite Score (0-100)',
    'Pillar Weight Mix',
    'Rated Pillars (/4)',
    'Valuation Score',
    'P/E',
    'EV/EBITDA',
    'Fwd P/E',
    'Return on Capital Score',
    'RoCE %',
    'ROE %',
    '3Y Avg RoCE %',
    'Margin Trends Score',
    'TTM OPM %',
    'OPM YoY Delta (pp)',
    'Margin Window',
    'Guidance Reliability Score',
    'Hit Rate %',
    'Evaluated Quarters',
    'Beat Count',
    'In-Range Count',
    'Missed Count',
    'Management Style',
  ];

  const lines = [headers.map(csvSafeCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.ticker,
        r.companyName,
        r.compositeScore,
        weightSummary,
        r.ratedPillarCount,
        r.valuationScore,
        r.stockPE,
        r.trailingEvEbitda,
        r.forwardPEMid,
        r.capitalReturnScore,
        r.rocePct,
        r.roePct,
        r.roceAvg3y,
        r.marginTrendScore,
        r.ttmOpmPct,
        r.opmDeltaYoYPp,
        r.opmPeriodBasis,
        r.guidanceScore,
        r.hitRatePct,
        r.evaluatedCount,
        r.beatCount,
        r.inRangeCount,
        r.missedCount,
        r.managementStyle,
      ]
        .map(csvSafeCell)
        .join(','),
    );
  }
  return lines.join('\n');
}
