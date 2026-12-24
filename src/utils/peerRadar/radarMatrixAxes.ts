import {
  RADAR_MATRIX_PILLARS,
  RADAR_MATRIX_SUB_AXES,
  type PeerRadarMatrixRow,
  type RadarChartAxisDatum,
  type RadarMatrixPillarKey,
  type RadarMatrixSubAxisKey,
} from './radarMatrixTypes.ts';

function meanScores(values: Array<number | null>): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (valid.length === 0) return null;
  return Math.round((valid.reduce((sum, v) => sum + v, 0) / valid.length) * 10) / 10;
}

export function buildRadarBenchmarksAndAxes(rows: ReadonlyArray<PeerRadarMatrixRow>): {
  pillarBenchmarks: Record<RadarMatrixPillarKey, number | null>;
  subAxisBenchmarks: Record<RadarMatrixSubAxisKey, number | null>;
  pillarAxes: RadarChartAxisDatum[];
  subMetricAxes: RadarChartAxisDatum[];
} {
  const pillarBenchmarks: Record<RadarMatrixPillarKey, number | null> = {
    valuation: meanScores(rows.map((r) => r.valuationScore)),
    capital_return: meanScores(rows.map((r) => r.capitalReturnScore)),
    margin_trend: meanScores(rows.map((r) => r.marginTrendScore)),
    guidance: meanScores(rows.map((r) => r.guidanceScore)),
  };

  const subAxisBenchmarks: Record<RadarMatrixSubAxisKey, number | null> = {
    pe_value: meanScores(rows.map((r) => r.subScores.pe_value)),
    ev_ebitda_value: meanScores(rows.map((r) => r.subScores.ev_ebitda_value)),
    roce: meanScores(rows.map((r) => r.subScores.roce)),
    roe: meanScores(rows.map((r) => r.subScores.roe)),
    opm_level: meanScores(rows.map((r) => r.subScores.opm_level)),
    opm_trend: meanScores(rows.map((r) => r.subScores.opm_trend)),
    guidance_hit: meanScores(rows.map((r) => r.subScores.guidance_hit)),
  };

  const pillarAxes: RadarChartAxisDatum[] = RADAR_MATRIX_PILLARS.map((pillar) => {
    const datum: RadarChartAxisDatum = {
      axisKey: pillar.key,
      label: pillar.label,
      shortLabel: pillar.shortLabel,
      benchmarkScore: pillarBenchmarks[pillar.key] ?? 0,
    };
    for (const row of rows) {
      const val =
        pillar.key === 'valuation'
          ? row.valuationScore
          : pillar.key === 'capital_return'
            ? row.capitalReturnScore
            : pillar.key === 'margin_trend'
              ? row.marginTrendScore
              : row.guidanceScore;
      datum[row.ticker] = val ?? 0;
    }
    return datum;
  });

  const subMetricAxes: RadarChartAxisDatum[] = RADAR_MATRIX_SUB_AXES.map((axis) => {
    const datum: RadarChartAxisDatum = {
      axisKey: axis.key,
      label: axis.label,
      shortLabel: axis.shortLabel,
      benchmarkScore: subAxisBenchmarks[axis.key] ?? 0,
    };
    for (const row of rows) {
      datum[row.ticker] = row.subScores[axis.key] ?? 0;
    }
    return datum;
  });

  return {
    pillarBenchmarks,
    subAxisBenchmarks,
    pillarAxes,
    subMetricAxes,
  };
}
