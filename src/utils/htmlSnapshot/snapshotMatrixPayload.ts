import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../../types/financial.ts';
import type { PeerCashConversionSummary } from '../cashWorkingCapital.ts';
import { computePeerCashConversionSummary } from '../cashWorkingCapitalSummary.ts';
import {
  computeCorrelationTickerOrder,
  computePriceCorrelationMatrix,
  CORRELATION_WINDOWS,
  type CorrelationOrderMode,
  type CorrelationPairInsight,
  type CorrelationWindow,
} from '../priceCorrelationMatrix.ts';
import {
  computeRelativeValuationSeries,
  RELATIVE_RATIO_METRIC_OPTIONS,
  type RelativeRatioMetric,
} from '../relativeValuation.ts';
import {
  computePriceDistancePct,
  createEmptyThesisNote,
  type ConvictionLevel,
  type ResearchStance,
  type ThesisNotesMap,
} from '../researchThesis.ts';
import {
  buildValuationGrowthScatter,
  SCATTER_PRESETS,
  type ValuationGrowthScatterResult,
} from '../valuationScenarios/scatterQuadrant.ts';
import {
  computePeerScenarioRow,
  loadScenarioOverrides,
  type PeerScenarioRow,
} from '../valuationScenarios/scenarioModels.ts';
import type { SnapshotPeerSummary } from './snapshotTypes.ts';

export interface SnapshotScatterPresetPayload {
  id: string;
  label: string;
  result: ValuationGrowthScatterResult;
}

export interface SnapshotRelativeCompactPoint {
  ms: number;
  d: string;
  p: string;
  r: number;
  a: number;
  b: number;
}

export interface SnapshotCorrelationWindowPayload {
  tickers: string[];
  clusteredOrder: string[];
  avgOrder: string[];
  cellsByTicker: Record<string, Record<string, { r: number | null; w: number; diag: boolean }>>;
  validPairCount: number;
  totalPairCount: number;
  avgCorrelation: number | null;
  strongestPair: CorrelationPairInsight | null;
  weakestPair: CorrelationPairInsight | null;
  hasAnyCorrelation: boolean;
  dateRange: { start: string; end: string } | null;
}

export interface SnapshotThesisCardItem {
  ticker: string;
  companyName: string;
  color: string;
  cmp: number | null;
  conviction: ConvictionLevel;
  stance: ResearchStance;
  targetBuyPrice: number | null;
  buyDistancePct: number | null;
  targetExitPrice: number | null;
  exitUpsidePct: number | null;
  hitRatePct: number | null;
  thesis: string;
  catalysts: string;
  risks: string;
  updatedAt: string;
}

export interface SnapshotMatrixExtendedPayload {
  scatterPresets: SnapshotScatterPresetPayload[];
  scenarios: {
    pe: PeerScenarioRow[];
    evEbitda: PeerScenarioRow[];
    bankTickers: string[];
  };
  relative: {
    metrics: ReadonlyArray<{ value: RelativeRatioMetric; label: string; shortLabel: string }>;
    seriesByKey: Record<string, { points: SnapshotRelativeCompactPoint[]; reason: string | null }>;
  };
  cashWc: PeerCashConversionSummary[];
  thesis: SnapshotThesisCardItem[];
  correlation: {
    orderModes: ReadonlyArray<{ key: CorrelationOrderMode; label: string }>;
    windows: Record<CorrelationWindow, SnapshotCorrelationWindowPayload>;
  };
}

export function buildSnapshotMatrixExtendedPayload(params: {
  peers: CompanyPeerData[];
  peerSummaries: SnapshotPeerSummary[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  thesisNotes?: ThesisNotesMap;
  reportingLagDays: number;
}): SnapshotMatrixExtendedPayload {
  const {
    peers,
    peerSummaries,
    guidanceByTicker,
    credibilityByTicker,
    thesisNotes = {},
    reportingLagDays,
  } = params;

  const scatterPresets: SnapshotScatterPresetPayload[] = SCATTER_PRESETS.map((preset) => ({
    id: preset.id,
    label: preset.label,
    result: buildValuationGrowthScatter({
      peers,
      xMetric: preset.xMetric,
      yMetric: preset.yMetric,
      guidanceByTicker,
      credibilityByTicker,
    }),
  }));

  const scenarioOverrides = loadScenarioOverrides();
  const peRows: PeerScenarioRow[] = [];
  const evRows: PeerScenarioRow[] = [];
  const bankSet = new Set<string>();
  peers.forEach((peer, idx) => {
    const g = guidanceByTicker[peer.ticker] ?? null;
    const ov = scenarioOverrides[peer.ticker] ?? null;
    const peRow = computePeerScenarioRow({ peer, peerIndex: idx, guidance: g, mode: 'pe', override: ov });
    if (peRow) {
      peRows.push(peRow);
      if (peRow.isBank) bankSet.add(peer.ticker);
    }
    const evRow = computePeerScenarioRow({ peer, peerIndex: idx, guidance: g, mode: 'ev_ebitda', override: ov });
    if (evRow) evRows.push(evRow);
  });

  const relPeers = peers.slice(0, 10);
  const seriesByKey: Record<string, { points: SnapshotRelativeCompactPoint[]; reason: string | null }> = {};
  for (const mOpt of RELATIVE_RATIO_METRIC_OPTIONS) {
    for (let i = 0; i < relPeers.length; i++) {
      for (let j = 0; j < relPeers.length; j++) {
        if (i === j) continue;
        const pA = relPeers[i];
        const pB = relPeers[j];
        const res = computeRelativeValuationSeries(pA, pB, mOpt.value, reportingLagDays, 'all');
        const key = `${mOpt.value}__${pA.ticker}__${pB.ticker}`;
        if (res.points.length > 0 || res.unavailableReason) {
          seriesByKey[key] = {
            points: res.points.map((pt) => ({
              ms: pt.dateMs,
              d: pt.dateLabel,
              p: pt.periodLabel,
              r: pt.ratio,
              a: pt.multipleA,
              b: pt.multipleB,
            })),
            reason: res.unavailableReason,
          };
        }
      }
    }
  }

  const cashWc = peers.map((peer, idx) => computePeerCashConversionSummary(peer, idx));

  const colorByTicker = new Map(peerSummaries.map((s) => [s.ticker, s.color]));
  const cmpByTicker = new Map(peerSummaries.map((s) => [s.ticker, s.currentPrice]));
  const thesis: SnapshotThesisCardItem[] = peers.map((peer) => {
    const note = thesisNotes[peer.ticker] ?? createEmptyThesisNote(peer.ticker);
    const cmp = cmpByTicker.get(peer.ticker) ?? null;
    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      color: colorByTicker.get(peer.ticker) ?? '#2563EB',
      cmp,
      conviction: note.conviction,
      stance: note.stance,
      targetBuyPrice: note.targetBuyPrice,
      buyDistancePct: computePriceDistancePct(note.targetBuyPrice, cmp),
      targetExitPrice: note.targetExitPrice,
      exitUpsidePct: computePriceDistancePct(note.targetExitPrice, cmp),
      hitRatePct: credibilityByTicker[peer.ticker]?.hitRatePct ?? null,
      thesis: note.thesis,
      catalysts: note.catalysts,
      risks: note.risks,
      updatedAt: note.updatedAt,
    };
  });

  const windows = {} as Record<CorrelationWindow, SnapshotCorrelationWindowPayload>;
  for (const w of CORRELATION_WINDOWS) {
    const mat = computePriceCorrelationMatrix(peers, w.key);
    const compactCells: Record<string, Record<string, { r: number | null; w: number; diag: boolean }>> = {};
    for (const rT of mat.tickers) {
      compactCells[rT] = {};
      for (const cT of mat.tickers) {
        const cell = mat.cellsByTicker[rT]?.[cT];
        compactCells[rT][cT] = {
          r: cell?.correlation ?? null,
          w: cell?.overlapWeeks ?? 0,
          diag: Boolean(cell?.isDiagonal),
        };
      }
    }
    windows[w.key] = {
      tickers: mat.tickers,
      clusteredOrder: computeCorrelationTickerOrder(mat, 'clustered'),
      avgOrder: computeCorrelationTickerOrder(mat, 'avg_corr'),
      cellsByTicker: compactCells,
      validPairCount: mat.validPairCount,
      totalPairCount: mat.totalPairCount,
      avgCorrelation: mat.avgCorrelation,
      strongestPair: mat.strongestPair,
      weakestPair: mat.weakestPair,
      hasAnyCorrelation: mat.hasAnyCorrelation,
      dateRange: mat.dateRange,
    };
  }

  return {
    scatterPresets,
    scenarios: { pe: peRows, evEbitda: evRows, bankTickers: Array.from(bankSet) },
    relative: { metrics: RELATIVE_RATIO_METRIC_OPTIONS, seriesByKey },
    cashWc,
    thesis,
    correlation: {
      orderModes: [
        { key: 'basket', label: 'Basket' },
        { key: 'clustered', label: 'Clustered' },
        { key: 'avg_corr', label: 'Avg r' },
      ],
      windows,
    },
  };
}
