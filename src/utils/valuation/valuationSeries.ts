import type {
  BuiltInMetricKey,
  CompanyPeerData,
  CustomFormulaMetric,
  ManagementGuidance,
  MetricDefinition,
  MetricKey,
  PeerRadarAxisKey,
  PeerRadarAxisPoint,
  PeerRadarChartData,
  PeerRadarRawMetrics,
  ProjectedFinancials,
  WeeklyPePoint,
} from '../../types/financial.ts';
import {
  evaluateFormulaExpression,
  extractFormulaDependencies,
  isCustomMetricKey,
} from '../chartEnhancements.ts';
import {
  BUILTIN_METRIC_KEYS,
  METRIC_OPTIONS,
  METRIC_SPECS,
  METRIC_SPEC_BY_KEY,
  toMetricDefinitionFromCustom,
} from './metricSpecs.ts';
import {
  buildStepSeriesFromTable,
  findRowByKeywords,
  getLatestBorrowingsCr,
  getLatestTtmBaseline,
  interpolateSeriesAtTimestamp,
  isBankOrFinancePeer,
  isValuationStepMetric,
  lookupLatestAtOrBefore,
  lookupWeeklyPriceNearTimestamp,
  normalizeRowLabel,
  snapSeriesToWeeklyTimeline,
  type DatedPoint,
} from './tableHelpers.ts';
import {
  applyReportingLag,
  parsePeriodEndMs,
  type AlignedChartRow,
  type TimelineSlot,
  type ZoomWindow,
} from './timelineAndZoom.ts';

/**
 * Computes weekly historical TTM P/E time series using split-adjusted weekly closing prices
 * and lagged rolling 4Q TTM EPS (with annual EPS fallback) for the Weekly TTM P/E chart.
 */
export function computeWeeklyPeSeries(
  peer: CompanyPeerData,
  reportingLagDays = 45,
): WeeklyPePoint[] {
  const ttmEpsSeries = buildStepSeriesFromTable(
    peer.screener.quarters,
    ['eps in rs', 'eps'],
    reportingLagDays,
    4,
  );

  // Annual EPS fallback for earlier dates or recently listed stocks with < 4 quarters
  const annualEpsSeries = buildStepSeriesFromTable(
    peer.screener.profitLoss,
    ['eps in rs', 'eps'],
    reportingLagDays,
    1,
  );

  const weeklySeries: WeeklyPePoint[] = [];

  for (const pt of peer.weeklyPrices) {
    const eps =
      lookupLatestAtOrBefore(ttmEpsSeries, pt.timestamp) ??
      lookupLatestAtOrBefore(annualEpsSeries, pt.timestamp);

    if (eps !== null && eps > 0.05) {
      const pe = pt.close / eps;
      if (Number.isFinite(pe) && pe > 1 && pe <= 350) {
        weeklySeries.push({
          date: pt.date,
          pe: Math.round(pe * 100) / 100,
        });
      }
    }
  }

  return weeklySeries;
}

/**
 * Projects 1st-level P&L line items strictly from explicit extracted management guidance
 * or user-entered custom guidance. Returns null when no real/custom numeric guidance exists
 * (never fabricates a trailing run-rate fallback or P/E price targets).
 */
export function computeGuidanceProjection(
  peer: CompanyPeerData,
  guidance: ManagementGuidance | null,
): ProjectedFinancials | null {
  if (!guidance) return null;

  const { salesGrowthPct, opmPct, netProfitGrowthPct, epsTarget } = guidance.targets;
  const hasExplicitGuidance =
    salesGrowthPct !== null ||
    opmPct !== null ||
    netProfitGrowthPct !== null ||
    epsTarget !== null;

  if (!hasExplicitGuidance) return null;

  const baseline = getLatestTtmBaseline(peer);

  const projectedSales =
    salesGrowthPct !== null && baseline.sales !== null
      ? Math.round(baseline.sales * (1 + salesGrowthPct / 100))
      : null;

  const projectedOpmPct =
    opmPct !== null ? opmPct : salesGrowthPct !== null ? baseline.opmPct : null;

  const projectedOperatingProfit =
    projectedSales !== null && projectedOpmPct !== null
      ? Math.round((projectedSales * projectedOpmPct) / 100)
      : opmPct !== null && baseline.sales !== null
        ? Math.round((baseline.sales * opmPct) / 100)
        : salesGrowthPct !== null && baseline.operatingProfit !== null
          ? Math.round(baseline.operatingProfit * (1 + salesGrowthPct / 100))
          : null;

  const projectedExpenses =
    projectedSales !== null && projectedOperatingProfit !== null
      ? Math.round(projectedSales - projectedOperatingProfit)
      : null;

  let projectedNetProfit: number | null = null;
  let projectedEps: number | null = null;

  if (epsTarget !== null) {
    projectedEps = epsTarget;
    if (baseline.eps && baseline.eps > 0 && baseline.netProfit !== null) {
      projectedNetProfit = Math.round(baseline.netProfit * (projectedEps / baseline.eps));
    }
  } else if (netProfitGrowthPct !== null) {
    const npMult = 1 + netProfitGrowthPct / 100;
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * npMult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * npMult * 100) / 100 : null;
  } else if (
    projectedOperatingProfit !== null &&
    baseline.operatingProfit !== null &&
    baseline.operatingProfit > 0
  ) {
    const earningsMult = Math.max(
      0.2,
      Math.min(3.5, projectedOperatingProfit / baseline.operatingProfit),
    );
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * earningsMult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * earningsMult * 100) / 100 : null;
  } else if (salesGrowthPct !== null) {
    const mult = 1 + salesGrowthPct / 100;
    projectedNetProfit =
      baseline.netProfit !== null ? Math.round(baseline.netProfit * mult) : null;
    projectedEps =
      baseline.eps !== null ? Math.round(baseline.eps * mult * 100) / 100 : null;
  }

  const impliedSalesGrowthPct =
    baseline.sales && baseline.sales > 0 && projectedSales !== null
      ? Math.round(((projectedSales - baseline.sales) / baseline.sales) * 1000) / 10
      : salesGrowthPct;

  const impliedNetProfitGrowthPct =
    baseline.netProfit && baseline.netProfit > 0 && projectedNetProfit !== null
      ? Math.round(((projectedNetProfit - baseline.netProfit) / baseline.netProfit) * 1000) / 10
      : netProfitGrowthPct;

  return {
    horizonLabel: guidance.horizonLabel || 'Next 12M',
    baseSales: baseline.sales,
    baseOperatingProfit: baseline.operatingProfit,
    baseOpmPct: baseline.opmPct,
    baseNetProfit: baseline.netProfit,
    baseEps: baseline.eps,
    projectedSales,
    projectedExpenses,
    projectedOperatingProfit,
    projectedOpmPct,
    projectedNetProfit,
    projectedEps,
    impliedSalesGrowthPct,
    impliedNetProfitGrowthPct,
    basisNote: guidance.isUserCustomized
      ? 'Custom Analyst Guidance'
      : 'Extracted Management Guidance',
  };
}

/**
 * Estimates split-adjusted share count (in Crores) aligned with Yahoo Finance split-adjusted prices.
 * Uses current Market Cap / Price as anchor, refined across historical years using Screener's
 * split-adjusted Net Profit / EPS ratio (which tracks real equity dilution/QIPs).
 */
function buildSplitAdjustedSharesLookup(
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

function buildBookEquitySeries(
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

/**
 * Computes historical Quarterly and Yearly Valuation multiples (P/E, EV/EBITDA, P/B,
 * Market Cap / Sales) from split-adjusted Yahoo Finance weekly prices and Screener.in
 * 1st-level financial statements.
 */
export function computeValuationSeriesForPeer(
  peer: CompanyPeerData,
  metric: MetricKey,
  reportingLagDays: number,
): DatedPoint[] {
  if (peer.weeklyPrices.length === 0) return [];

  const round2 = (v: number) => Math.round(v * 100) / 100;

  if (metric === 'val_q_pe' || metric === 'val_fwd_pe') {
    const ttmEps = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['eps in rs', 'eps'],
      reportingLagDays,
      4,
    );
    const out: DatedPoint[] = [];
    for (const pt of ttmEps) {
      if (pt.value <= 0.05) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      if (price === null) continue;
      const pe = price / pt.value;
      if (Number.isFinite(pe) && pe > 0 && pe <= 500) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(pe), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  const getSharesCr = buildSplitAdjustedSharesLookup(peer, reportingLagDays);

  if (metric === 'val_q_ev_ebitda' || metric === 'val_fwd_ev_ebitda') {
    // Only non-bank peers with 1st-level Operating Profit (EBITDA) + Balance Sheet Borrowings
    const ebitdaSeries = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['operating profit'],
      reportingLagDays,
      4,
    );
    const borrowingsSeries = buildStepSeriesFromTable(
      peer.screener.balanceSheet,
      ['borrowings', 'borrowing'],
      reportingLagDays,
      1,
    );
    if (ebitdaSeries.length === 0 || borrowingsSeries.length === 0) return [];

    const out: DatedPoint[] = [];
    for (const pt of ebitdaSeries) {
      if (pt.value <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      const sharesCr = getSharesCr(pt.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const debt = lookupLatestAtOrBefore(borrowingsSeries, pt.effectiveMs) ?? borrowingsSeries[0].value;
      const evCr = price * sharesCr + Math.max(0, debt);
      const ratio = evCr / pt.value;
      if (Number.isFinite(ratio) && ratio > 0 && ratio <= 250) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(ratio), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  if (metric === 'val_q_pb') {
    const bookEquitySeries = buildBookEquitySeries(peer, reportingLagDays, false);
    if (bookEquitySeries.length === 0) return [];

    const quarterDates: { effectiveMs: number; periodLabel: string }[] = [];
    for (const rawCol of peer.screener.quarters.columns) {
      const trimmed = rawCol.trim();
      const periodMs = parsePeriodEndMs(trimmed);
      if (periodMs !== null) {
        quarterDates.push({
          effectiveMs: applyReportingLag(periodMs, reportingLagDays),
          periodLabel: trimmed.replace(/\s*\([^)]*\)$/, '').trim(),
        });
      }
    }
    quarterDates.sort((a, b) => a.effectiveMs - b.effectiveMs);

    const anchorDates =
      quarterDates.length > 0
        ? quarterDates
        : bookEquitySeries.map((pt) => ({
            effectiveMs: pt.effectiveMs,
            periodLabel: pt.periodLabel,
          }));

    const out: DatedPoint[] = [];
    for (const anchor of anchorDates) {
      const bookEquity = lookupLatestAtOrBefore(bookEquitySeries, anchor.effectiveMs);
      if (bookEquity === null || bookEquity <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, anchor.effectiveMs);
      const sharesCr = getSharesCr(anchor.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const pb = (price * sharesCr) / bookEquity;
      if (Number.isFinite(pb) && pb > 0 && pb <= 250) {
        out.push({
          effectiveMs: anchor.effectiveMs,
          value: round2(pb),
          periodLabel: anchor.periodLabel,
        });
      }
    }
    return out;
  }

  if (metric === 'val_q_mcap_sales') {
    const salesSeries = buildStepSeriesFromTable(
      peer.screener.quarters,
      ['sales', 'revenue'],
      reportingLagDays,
      4,
    );
    if (salesSeries.length === 0) return [];

    const out: DatedPoint[] = [];
    for (const pt of salesSeries) {
      if (pt.value <= 0) continue;
      const price = lookupWeeklyPriceNearTimestamp(peer.weeklyPrices, pt.effectiveMs);
      const sharesCr = getSharesCr(pt.effectiveMs);
      if (price === null || sharesCr === null) continue;
      const ratio = (price * sharesCr) / pt.value;
      if (Number.isFinite(ratio) && ratio > 0 && ratio <= 250) {
        out.push({ effectiveMs: pt.effectiveMs, value: round2(ratio), periodLabel: pt.periodLabel });
      }
    }
    return out;
  }

  return [];
}

function getMetricStepSeriesForPeer(
  peer: CompanyPeerData,
  metric: MetricKey,
  reportingLagDays: number,
): DatedPoint[] {
  if (isValuationStepMetric(metric)) {
    return computeValuationSeriesForPeer(peer, metric, reportingLagDays);
  }
  const spec = METRIC_SPEC_BY_KEY.get(metric);
  if (!spec || !spec.section || !spec.keywords) return [];
  return buildStepSeriesFromTable(
    peer.screener[spec.section],
    spec.keywords,
    reportingLagDays,
    spec.rollingWindow ?? 1,
  );
}

/**
 * Returns only the chart parameters actually present with numeric data in at least one
 * active peer in the current basket, and dynamically formats bank/non-bank alias labels
 * (e.g. Sales vs Revenue, Operating Profit vs Financing Profit, OPM % vs Financing Margin %).
 */
export function getAvailableMetricOptions(
  peers: CompanyPeerData[],
  customMetrics: CustomFormulaMetric[] = [],
): MetricDefinition[] {
  if (peers.length === 0) {
    return [...METRIC_OPTIONS, ...customMetrics.map(toMetricDefinitionFromCustom)];
  }

  const available: MetricDefinition[] = [];

  for (const spec of METRIC_SPECS) {
    if (spec.key === 'stock_price') {
      if (peers.some((p) => p.weeklyPrices.length > 0)) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
        });
      }
      continue;
    }

    if (spec.key === 'hist_pe') {
      if (peers.some((p) => computeWeeklyPeSeries(p, 45).length > 0)) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
          ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
        });
      }
      continue;
    }

    if (isValuationStepMetric(spec.key)) {
      const hasValData = peers.some(
        (p) =>
          computeValuationSeriesForPeer(p, spec.key, 45).length > 0 ||
          computeValuationSeriesForPeer(p, spec.key, 0).length > 0,
      );
      if (hasValData) {
        available.push({
          key: spec.key,
          label: spec.label,
          shortLabel: spec.shortLabel,
          unit: spec.unit,
          category: spec.category,
          isStepSeries: spec.isStepSeries,
          ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
        });
      }
      continue;
    }

    if (!spec.section || !spec.keywords) continue;

    const minPoints = spec.rollingWindow ?? 1;
    let hasAnyData = false;
    let sawPrimary = false;
    let sawSecondary = false;

    for (const peer of peers) {
      const table = peer.screener[spec.section];
      const row = findRowByKeywords(table, spec.keywords);
      if (!row) continue;

      let validDatedCount = 0;
      for (let i = 0; i < table.columns.length; i++) {
        if (
          parsePeriodEndMs(table.columns[i]) !== null &&
          typeof row.values[i] === 'number' &&
          Number.isFinite(row.values[i])
        ) {
          validDatedCount++;
        }
      }

      if (validDatedCount >= minPoints) {
        hasAnyData = true;
        if (spec.aliasLabels) {
          const cleanLabel = normalizeRowLabel(row.label);
          if (cleanLabel === spec.aliasLabels.primaryKeyword) sawPrimary = true;
          if (cleanLabel === spec.aliasLabels.secondaryKeyword) sawSecondary = true;
        }
      }
    }

    if (!hasAnyData) continue;

    let displayLabel = spec.label;
    if (spec.aliasLabels) {
      if (sawPrimary && sawSecondary) {
        displayLabel = spec.aliasLabels.mixedLabel;
      } else if (sawSecondary && !sawPrimary) {
        displayLabel = spec.aliasLabels.secondaryLabel;
      } else if (sawPrimary && !sawSecondary) {
        displayLabel = spec.aliasLabels.primaryLabel;
      }
    }

    available.push({
      key: spec.key,
      label: displayLabel,
      shortLabel: spec.shortLabel,
      unit: spec.unit,
      category: spec.category,
      isStepSeries: spec.isStepSeries,
      ...(spec.derivationNote ? { derivationNote: spec.derivationNote } : {}),
    });
  }

  // Append user-defined Custom Formula Ratios whose formula dependencies exist in this basket
  if (customMetrics.length > 0) {
    const availableKeySet = new Set<string>(available.map((m) => m.key));
    for (const custom of customMetrics) {
      const deps = extractFormulaDependencies(custom.formula, BUILTIN_METRIC_KEYS);
      if (deps.length > 0 && deps.every((d) => availableKeySet.has(d))) {
        available.push(toMetricDefinitionFromCustom(custom));
      }
    }
  }

  return available;
}

/**
 * Builds an aligned historical weekly dataset for a single line-chart pane, supporting
 * shared X-axis zoom, Fair Comparison Mode (0% indexed at start of visible zoomed window),
 * and Reporting Delay Alignment (~45 days). Future slots keep actual peer values null so
 * actual lines always terminate cleanly at latest reported data.
 */
export function buildAlignedPaneData(params: {
  peers: CompanyPeerData[];
  timeline: TimelineSlot[];
  zoomWindow?: ZoomWindow;
  metric: MetricKey;
  fairComparison: boolean;
  reportingLagDays: number;
  customMetrics?: CustomFormulaMetric[];
}): AlignedChartRow[] {
  const {
    peers,
    timeline,
    zoomWindow,
    metric,
    fairComparison,
    reportingLagDays,
    customMetrics = [],
  } = params;

  const visibleTimeline = zoomWindow
    ? timeline.slice(
        Math.max(0, zoomWindow.start),
        Math.min(timeline.length, zoomWindow.end + 1),
      )
    : timeline;

  if (isCustomMetricKey(metric)) {
    const customDef = customMetrics.find((m) => m.key === metric);
    const deps: BuiltInMetricKey[] = customDef
      ? extractFormulaDependencies(customDef.formula, BUILTIN_METRIC_KEYS)
      : [];

    const rows: AlignedChartRow[] = visibleTimeline.map((slot) => {
      const row: AlignedChartRow = {
        date: slot.date,
        timestamp: slot.timestamp,
        ...(slot.isFuture ? { isFuture: true } : {}),
      };
      for (const peer of peers) {
        row[peer.ticker] = null;
      }
      return row;
    });

    if (customDef && deps.length > 0 && rows.length > 0) {
      const depRowsByKey = new Map<BuiltInMetricKey, AlignedChartRow[]>();
      for (const dep of deps) {
        depRowsByKey.set(
          dep,
          buildAlignedPaneData({
            peers,
            timeline,
            zoomWindow,
            metric: dep,
            fairComparison: false,
            reportingLagDays,
          }),
        );
      }

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (row.isFuture) continue;

        let rowActualDots: Record<string, string> | undefined;
        for (const peer of peers) {
          const inputs: Record<string, number | null> = {};
          for (const dep of deps) {
            const depRow = depRowsByKey.get(dep)?.[i];
            const val = depRow?.[peer.ticker];
            inputs[dep] = typeof val === 'number' && Number.isFinite(val) ? val : null;
            if (!rowActualDots?.[peer.ticker] && depRow?.actualDots?.[peer.ticker]) {
              if (!rowActualDots) rowActualDots = {};
              rowActualDots[peer.ticker] = depRow.actualDots[peer.ticker];
            }
          }
          row[peer.ticker] = evaluateFormulaExpression(customDef.formula, inputs);
        }
        if (rowActualDots) {
          row.actualDots = rowActualDots;
        }
      }
    }

    if (fairComparison) {
      const baseByTicker = new Map<string, number>();
      for (const peer of peers) {
        for (const row of rows) {
          const v = row[peer.ticker];
          if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
            baseByTicker.set(peer.ticker, v);
            break;
          }
        }
      }
      for (const row of rows) {
        let rowRaw: Record<string, number> | undefined;
        for (const peer of peers) {
          const v = row[peer.ticker];
          const base = baseByTicker.get(peer.ticker);
          if (typeof v === 'number' && Number.isFinite(v)) {
            if (!rowRaw) rowRaw = {};
            rowRaw[peer.ticker] = v;
            if (base !== undefined && base !== 0) {
              row[peer.ticker] = Math.round(((v - base) / Math.abs(base)) * 10000) / 100;
            }
          }
        }
        if (rowRaw) {
          row.rawValues = rowRaw;
        }
      }
    }

    return rows;
  }

  const historicalTimeline = timeline.filter((slot) => !slot.isFuture);

  // Precompute lookup maps per peer
  const priceMaps = new Map<string, Map<string, number>>();
  const stepMaps = new Map<string, DatedPoint[]>();
  const dotLabelMaps = new Map<string, Map<string, string>>();
  const peMaps = new Map<string, Map<string, number>>();

  for (const peer of peers) {
    if (metric === 'stock_price') {
      const m = new Map<string, number>();
      for (const pt of peer.weeklyPrices) {
        m.set(pt.date, pt.close);
      }
      priceMaps.set(peer.ticker, m);
    } else if (metric === 'hist_pe') {
      const weeklyPe = computeWeeklyPeSeries(peer, reportingLagDays);
      const m = new Map<string, number>();
      for (const pt of weeklyPe) {
        m.set(pt.date, pt.pe);
      }
      peMaps.set(peer.ticker, m);
    } else {
      const rawSeries = getMetricStepSeriesForPeer(peer, metric, reportingLagDays);
      const { snappedPoints, dotLabelByDate } = snapSeriesToWeeklyTimeline(
        rawSeries,
        historicalTimeline,
      );
      stepMaps.set(peer.ticker, snappedPoints);
      dotLabelMaps.set(peer.ticker, dotLabelByDate);
    }
  }

  // Raw historical values per row (future slots stay null for actuals)
  const rows: AlignedChartRow[] = visibleTimeline.map((slot) => {
    const row: AlignedChartRow = {
      date: slot.date,
      timestamp: slot.timestamp,
      ...(slot.isFuture ? { isFuture: true } : {}),
    };

    if (slot.isFuture) {
      for (const peer of peers) {
        row[peer.ticker] = null;
      }
      return row;
    }

    let rowActualDots: Record<string, string> | undefined;

    for (const peer of peers) {
      let val: number | null = null;
      if (metric === 'stock_price') {
        val = priceMaps.get(peer.ticker)?.get(slot.date) ?? null;
      } else if (metric === 'hist_pe') {
        val = peMaps.get(peer.ticker)?.get(slot.date) ?? null;
      } else {
        const series = stepMaps.get(peer.ticker) ?? [];
        val = interpolateSeriesAtTimestamp(series, slot.timestamp);
        const dotLabel = dotLabelMaps.get(peer.ticker)?.get(slot.date);
        if (dotLabel && val !== null && Number.isFinite(val)) {
          if (!rowActualDots) rowActualDots = {};
          rowActualDots[peer.ticker] = dotLabel;
        }
      }
      row[peer.ticker] = val;
    }

    if (rowActualDots) {
      row.actualDots = rowActualDots;
    }
    return row;
  });

  // Track first non-null base value per peer across the visible zoomed window
  const baseByTicker = new Map<string, number>();
  if (fairComparison) {
    for (const peer of peers) {
      for (const row of rows) {
        const v = row[peer.ticker];
        if (typeof v === 'number' && Number.isFinite(v) && v !== 0) {
          baseByTicker.set(peer.ticker, v);
          break;
        }
      }
    }

    for (const row of rows) {
      let rowRaw: Record<string, number> | undefined;
      for (const peer of peers) {
        const v = row[peer.ticker];
        const base = baseByTicker.get(peer.ticker);
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (!rowRaw) rowRaw = {};
          rowRaw[peer.ticker] = v;
          if (base !== undefined && base !== 0) {
            row[peer.ticker] = Math.round(((v - base) / Math.abs(base)) * 10000) / 100;
          }
        }
      }
      if (rowRaw) {
        row.rawValues = rowRaw;
      }
    }
  }

  return rows;
}

/**
 * Computes tight independent [min, max] Y-axis domains per peer across the currently
 * visible chart rows so each peer's line fits the full height of the chart pane
 * regardless of differences in company scale. Includes active guidance range bounds
 * for `guidanceTicker` so dashed Low/Mid/High lines never clip.
 */
export function computePeerAxisDomains(
  rows: AlignedChartRow[],
  tickers: string[],
  guidanceTickers?: string | string[] | null,
): Record<string, [number, number]> {
  const domains: Record<string, [number, number]> = {};
  const guidedSet = new Set<string>(
    Array.isArray(guidanceTickers)
      ? guidanceTickers
      : guidanceTickers
        ? [guidanceTickers]
        : [],
  );

  for (const ticker of tickers) {
    let min = Infinity;
    let max = -Infinity;
    const includeLegacyGuidance =
      typeof guidanceTickers === 'string' && guidanceTickers === ticker;
    const includePeerGuidance = guidedSet.size === 0 || guidedSet.has(ticker);
    const lowKey = `guidLow__${ticker}`;
    const midKey = `guidMid__${ticker}`;
    const highKey = `guidHigh__${ticker}`;

    for (const row of rows) {
      const v = row[ticker];
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (includePeerGuidance) {
        for (const gv of [row[lowKey], row[midKey], row[highKey]]) {
          if (typeof gv === 'number' && Number.isFinite(gv)) {
            if (gv < min) min = gv;
            if (gv > max) max = gv;
          }
        }
      }
      if (includeLegacyGuidance) {
        for (const gv of [row.guidLow, row.guidMid, row.guidHigh]) {
          if (typeof gv === 'number' && Number.isFinite(gv)) {
            if (gv < min) min = gv;
            if (gv > max) max = gv;
          }
        }
      }
    }

    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      domains[ticker] = [0, 1];
      continue;
    }

    if (min === max) {
      const pad = min === 0 ? 1 : Math.abs(min) * 0.1;
      const lower = min >= 0 ? Math.max(0, min - pad) : min - pad;
      domains[ticker] = [
        Math.floor(lower * 100) / 100,
        Math.ceil((max + pad) * 100) / 100,
      ];
      continue;
    }

    const span = max - min;
    const pad = span * 0.06;
    const lower = min >= 0 ? Math.max(0, min - pad) : min - pad;
    const upper = max + pad;

    domains[ticker] = [
      Math.floor(lower * 100) / 100,
      Math.ceil(upper * 100) / 100,
    ];
  }

  return domains;
}

const RADAR_AXES: {
  key: PeerRadarAxisKey;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'revenue_growth', label: 'Revenue Growth', shortLabel: 'Rev Growth' },
  { key: 'opm', label: 'OPM', shortLabel: 'OPM %' },
  { key: 'net_profit_margin', label: 'Net Profit Margin', shortLabel: 'NPM %' },
  { key: 'eps_growth', label: 'EPS Growth', shortLabel: 'EPS Growth' },
];

function computeYoYGrowthPctFromTables(
  peer: CompanyPeerData,
  keywords: string[],
): number | null {
  // 1) Prefer trailing 4Q sum vs prior 4Q sum when >= 8 dated quarterly columns exist
  const qTable = peer.screener.quarters;
  const qRow = findRowByKeywords(qTable, keywords);
  if (qRow) {
    const datedVals: { ms: number; val: number }[] = [];
    for (let i = 0; i < qTable.columns.length; i++) {
      const ms = parsePeriodEndMs(qTable.columns[i]);
      const val = qRow.values[i];
      if (ms !== null && typeof val === 'number' && Number.isFinite(val)) {
        datedVals.push({ ms, val });
      }
    }
    datedVals.sort((a, b) => a.ms - b.ms);
    if (datedVals.length >= 8) {
      const recent4 = datedVals.slice(-4).reduce((sum, p) => sum + p.val, 0);
      const prior4 = datedVals.slice(-8, -4).reduce((sum, p) => sum + p.val, 0);
      if (Math.abs(prior4) > 0.001) {
        return Math.round(((recent4 - prior4) / Math.abs(prior4)) * 1000) / 10;
      }
    }
  }

  // 2) Fallback to latest two dated annual Profit & Loss columns (or TTM vs latest FY if distinct)
  const plTable = peer.screener.profitLoss;
  const plRow = findRowByKeywords(plTable, keywords);
  if (!plRow) return null;

  const datedAnnual: { ms: number; val: number }[] = [];
  for (let i = 0; i < plTable.columns.length; i++) {
    const ms = parsePeriodEndMs(plTable.columns[i]);
    const val = plRow.values[i];
    if (ms !== null && typeof val === 'number' && Number.isFinite(val)) {
      datedAnnual.push({ ms, val });
    }
  }
  datedAnnual.sort((a, b) => a.ms - b.ms);

  if (datedAnnual.length >= 2) {
    const curr = datedAnnual[datedAnnual.length - 1].val;
    const prev = datedAnnual[datedAnnual.length - 2].val;
    if (Math.abs(prev) > 0.001) {
      return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
    }
  }

  return null;
}

/**
 * Extracts Revenue Growth (YoY %), OPM (%), Net Profit Margin (%), and EPS Growth (YoY %)
 * for every active peer and normalizes each axis onto a peer-relative 0–100 scale.
 * Edge cases:
 *  - Single peer or identical values across peers => neutral score 50
 *  - Missing metric for a peer => null (preserves valid peer bounds without NaN)
 */
export function computePeerRadarMetrics(peers: CompanyPeerData[]): PeerRadarChartData {
  const peerMetrics: PeerRadarRawMetrics[] = peers.map((peer) => {
    const baseline = getLatestTtmBaseline(peer);
    const revenueGrowth = computeYoYGrowthPctFromTables(peer, ['sales', 'revenue']);
    const opm =
      baseline.opmPct !== null && Number.isFinite(baseline.opmPct)
        ? Math.round(baseline.opmPct * 10) / 10
        : null;
    const netProfitMargin =
      baseline.sales !== null &&
      baseline.sales > 0 &&
      baseline.netProfit !== null &&
      Number.isFinite(baseline.netProfit)
        ? Math.round((baseline.netProfit / baseline.sales) * 1000) / 10
        : null;
    const epsGrowth = computeYoYGrowthPctFromTables(peer, ['eps in rs', 'eps']);

    return {
      ticker: peer.ticker,
      companyName: peer.companyName,
      revenue_growth: revenueGrowth,
      opm,
      net_profit_margin: netProfitMargin,
      eps_growth: epsGrowth,
    };
  });

  let hasAnyMetricData = false;

  const axes: PeerRadarAxisPoint[] = RADAR_AXES.map((axis) => {
    const validVals = peerMetrics
      .map((pm) => pm[axis.key])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

    const minRaw = validVals.length > 0 ? Math.min(...validVals) : null;
    const maxRaw = validVals.length > 0 ? Math.max(...validVals) : null;

    if (validVals.length > 0) {
      hasAnyMetricData = true;
    }

    const rawByTicker: Record<string, number | null> = {};
    const scoresByTicker: Record<string, number | null> = {};

    const point: PeerRadarAxisPoint = {
      axisKey: axis.key,
      axisLabel: axis.label,
      shortLabel: axis.shortLabel,
      minRaw,
      maxRaw,
      rawByTicker,
      scoresByTicker,
    };

    for (const pm of peerMetrics) {
      const rawVal = pm[axis.key];
      rawByTicker[pm.ticker] = rawVal;

      let score: number | null = null;
      if (rawVal !== null && minRaw !== null && maxRaw !== null) {
        if (Math.abs(maxRaw - minRaw) < 1e-9) {
          score = 50;
        } else {
          score = Math.round(((rawVal - minRaw) / (maxRaw - minRaw)) * 1000) / 10;
        }
      }
      scoresByTicker[pm.ticker] = score;
      point[pm.ticker] = score ?? 0;
    }

    return point;
  });

  return {
    axes,
    peerMetrics,
    isSinglePeer: peers.length <= 1,
    hasAnyMetricData,
  };
}

/**
 * Computes current trailing EV/EBITDA = (Market Cap + Latest Borrowings) ÷ TTM Operating Profit.
 * Returns null for banks/NBFCs, missing inputs, or out-of-range ratios.
 */
export function computeTrailingEvEbitda(peer: CompanyPeerData): number | null {
  if (isBankOrFinancePeer(peer)) return null;
  const mcapCr = peer.screener.topRatios.marketCapCr;
  const baseline = getLatestTtmBaseline(peer);
  if (mcapCr === null || !Number.isFinite(mcapCr) || mcapCr <= 0) return null;
  if (
    baseline.operatingProfit === null ||
    !Number.isFinite(baseline.operatingProfit) ||
    baseline.operatingProfit <= 0
  ) {
    return null;
  }
  const borrowings = getLatestBorrowingsCr(peer);
  const evCr = mcapCr + Math.max(0, borrowings ?? 0);
  const ratio = evCr / baseline.operatingProfit;
  if (!Number.isFinite(ratio) || ratio <= 0 || ratio > 250) return null;
  return Math.round(ratio * 100) / 100;
}
