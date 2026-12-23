import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type {
  GuidanceCredibilitySummary,
  MetricKey,
  TimeframeRange,
} from '../../src/types/financial.ts';
import {
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  computePeerAxisDomains,
  computePeerRadarMetrics,
  getInitialZoomWindowForTimeframe,
  getLatestTtmBaseline,
  getMetricDefinition,
  getMetricDerivationNote,
} from '../../src/utils/valuation.ts';
import {
  applyMultiPeerGuidanceOverlayToPaneRows,
  computeGuidanceCredibility,
  getMaxForwardGuidanceDateMsForPeers,
} from '../../src/utils/guidance.ts';
import { computeFocalVsPeerRadar } from '../../src/utils/focalPeerRadar.ts';
import { computePeerMatrixHeatmap } from '../../src/utils/peerMatrixHeatmap.ts';
import { generatePeerMatrixCsv } from '../../src/utils/peerMatrixCsvExport.ts';
import {
  computeCorrelationTickerOrder,
  computePriceCorrelationMatrix,
  type CorrelationOrderMode,
  type CorrelationWindow,
} from '../../src/utils/priceCorrelationMatrix.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import {
  VALID_METRIC_KEY_SET,
  downsampleArray,
  errText,
  okJson,
  resolveCachedPeers,
  summarizeLatestQuarter,
  type McpServerDeps,
} from './mcpShared.ts';
import { registerGuidanceAnalyticsReadTools } from './readToolsAnalyticsGuidance.ts';

export function registerAnalyticsReadTools(server: McpServer, deps: McpServerDeps): void {
  const { repo } = deps;

  server.registerTool(
    'compare_peers',
    {
      title: 'Compare Peer Group Matrix, Heatmap & Radars',
      description:
        'Runs EquityPeerPace’s full peer comparison engine for 1 or more cached stocks: TTM financial metrics, 5-tier peer percentile heatmap scores, 4-axis Peer Radar, 5-axis Focal vs. Peer Average Radar, management guidance credibility summary, and optional RFC 4180 CSV export.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .min(1)
          .describe('1 or more cached NSE/BSE tickers to compare'),
        focalTicker: z
          .string()
          .max(30)
          .optional()
          .describe('Optional focal stock ticker for 5-axis Focal vs. Peer Average radar (defaults to first ticker)'),
        includeCsv: z
          .boolean()
          .optional()
          .describe('When true, includes the 28-column Peer Matrix CSV string'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ tickers, focalTicker, includeCsv }) => {
      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length === 0) {
        return errText('None of the requested tickers are cached in the database.', { missingTickers });
      }

      const guidanceList = await Promise.all(peers.map((p) => repo.getGuidance(p.ticker)));
      const credibilityByTicker: Record<string, GuidanceCredibilitySummary> = {};
      peers.forEach((peer, idx) => {
        credibilityByTicker[peer.ticker] = computeGuidanceCredibility(peer, guidanceList[idx] ?? null);
      });

      const cleanFocal = focalTicker ? sanitizeTicker(focalTicker) : peers[0].ticker;
      const activeFocal = peers.some((p) => p.ticker === cleanFocal) ? cleanFocal : peers[0].ticker;

      const heatmap = computePeerMatrixHeatmap(peers, credibilityByTicker);
      const peerRadar4Axis = computePeerRadarMetrics(peers);
      const focalVsPeerRadar5Axis = computeFocalVsPeerRadar(peers, activeFocal);

      const matrixRows = peers.map((peer) => {
        const baseline = getLatestTtmBaseline(peer);
        const r = peer.screener.topRatios;
        return {
          ticker: peer.ticker,
          companyName: peer.companyName,
          sourceType: peer.screener.sourceType,
          latestPrice: peer.latestPrice ?? r.currentPrice,
          marketCapCr: r.marketCapCr,
          stockPE: r.stockPE,
          bookValue: r.bookValue,
          dividendYieldPct: r.dividendYieldPct,
          rocePct: r.rocePct,
          roePct: r.roePct,
          ttmSalesCr: baseline.sales,
          ttmOperatingProfitCr: baseline.operatingProfit,
          ttmOpmPct: baseline.opmPct,
          ttmNetProfitCr: baseline.netProfit,
          ttmEps: baseline.eps,
          latestQuarter: summarizeLatestQuarter(peer),
          guidanceCredibility: credibilityByTicker[peer.ticker],
          heatmapPercentiles: heatmap[peer.ticker],
        };
      });

      return okJson({
        peerCount: peers.length,
        focalTicker: activeFocal,
        missingTickers,
        matrix: matrixRows,
        focalVsPeerRadar5Axis: {
          focalTicker: focalVsPeerRadar5Axis.focalTicker,
          beatsPeerAvgCount: focalVsPeerRadar5Axis.beatsPeerAvgCount,
          comparableMetricCount: focalVsPeerRadar5Axis.comparableMetricCount,
          axes: focalVsPeerRadar5Axis.axes.map((a) => ({
            axisKey: a.axisKey,
            axisLabel: a.axisLabel,
            focalRaw: a.focalRaw,
            peerAvgRaw: a.peerAvgRaw,
            deltaRaw: a.deltaRaw,
            focalScore: a.focalScore,
            peerAvgScore: a.peerAvgScore,
            rawByTicker: a.rawByTicker,
            scoresByTicker: a.scoresByTicker,
          })),
        },
        peerRadar4Axis: {
          isSinglePeer: peerRadar4Axis.isSinglePeer,
          peerMetrics: peerRadar4Axis.peerMetrics,
          axes: peerRadar4Axis.axes.map((a) => ({
            axisKey: a.axisKey,
            axisLabel: a.axisLabel,
            minRaw: a.minRaw,
            maxRaw: a.maxRaw,
            rawByTicker: a.rawByTicker,
            scoresByTicker: a.scoresByTicker,
          })),
        },
        ...(includeCsv ? { csv: generatePeerMatrixCsv(peers, credibilityByTicker) } : {}),
      });
    },
  );

  server.registerTool(
    'compute_price_correlation',
    {
      title: 'Compute Weekly Price Correlation Matrix',
      description:
        'Calculates pairwise Pearson correlation coefficients (r) on aligned weekly close-to-close percentage returns across 2 or more cached stocks, including strongest/weakest pairs, average correlation, and clustered ordering.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .min(2)
          .describe('2 or more cached tickers'),
        window: z
          .enum(['1Y', '3Y', '5Y', 'ALL'])
          .optional()
          .describe('Lookback window (default 3Y)'),
        orderMode: z
          .enum(['basket', 'clustered', 'avg_corr'])
          .optional()
          .describe('Ticker ordering strategy (default clustered)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ tickers, window: win, orderMode }) => {
      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length < 2) {
        return errText('At least 2 cached stocks are required for price correlation.', {
          cachedFound: peers.map((p) => p.ticker),
          missingTickers,
        });
      }

      const lookback: CorrelationWindow = win ?? '3Y';
      const order: CorrelationOrderMode = orderMode ?? 'clustered';
      const result = computePriceCorrelationMatrix(peers, lookback);
      const orderedTickers = computeCorrelationTickerOrder(result, order);

      const matrixByTicker: Record<string, Record<string, number | null>> = {};
      for (const rowT of orderedTickers) {
        matrixByTicker[rowT] = {};
        for (const colT of orderedTickers) {
          matrixByTicker[rowT][colT] = result.cellsByTicker[rowT]?.[colT]?.correlation ?? null;
        }
      }

      return okJson({
        window: result.window,
        orderMode: order,
        orderedTickers,
        missingTickers,
        dateRange: result.dateRange,
        validPairCount: result.validPairCount,
        totalPairCount: result.totalPairCount,
        avgCorrelation: result.avgCorrelation,
        strongestPair: result.strongestPair,
        weakestPair: result.weakestPair,
        matrix: matrixByTicker,
      });
    },
  );

  server.registerTool(
    'get_chart_series',
    {
      title: 'Get Aligned Synchronized Chart Series',
      description:
        'Generates aligned weekly time-series data for one or more metrics across 1 or more cached stocks, supporting Fair Comparison Mode (0%-indexed), +45d reporting lag, multi-peer guidance overlays, and per-peer Y-axis domains.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .min(1)
          .describe('1 or more cached stock tickers'),
        metrics: z
          .array(z.string().min(1).max(40))
          .min(1)
          .max(12)
          .describe('1 to 12 MetricKey values (e.g. ["stock_price", "q_sales", "q_opm", "val_q_pe"])'),
        timeframe: z
          .enum(['1y', '3y', '5y'])
          .optional()
          .describe('Default zoom window preset (default 3y)'),
        fairComparison: z
          .boolean()
          .optional()
          .describe('If true (and >1 peer), indexes each series to 0% at window start (default false for raw numbers)'),
        reportingLagDays: z
          .number()
          .int()
          .min(0)
          .max(90)
          .optional()
          .describe('Reporting lag offset in days for quarterly announcements (default 45)'),
        showGuidanceOverlay: z
          .boolean()
          .optional()
          .describe('Include historical/forward management guidance target series when present (default true)'),
        maxPointsPerSeries: z
          .number()
          .int()
          .min(10)
          .max(350)
          .optional()
          .describe('Maximum weekly points per pane to return (downsampled evenly if exceeded; default 60)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({
      tickers,
      metrics,
      timeframe,
      fairComparison,
      reportingLagDays,
      showGuidanceOverlay,
      maxPointsPerSeries,
    }) => {
      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length === 0) {
        return errText('None of the requested tickers are cached in the database.', { missingTickers });
      }

      const invalidMetrics = metrics.filter((m) => !VALID_METRIC_KEY_SET.has(m));
      if (invalidMetrics.length > 0) {
        return errText('One or more metric keys are invalid.', { invalidMetrics });
      }

      const tf: TimeframeRange = timeframe ?? '3y';
      const lag = reportingLagDays ?? 45;
      const includeGuidance = showGuidanceOverlay !== false;
      const effectiveFairComparison = peers.length > 1 ? Boolean(fairComparison) : false;
      const pointCap = maxPointsPerSeries ?? 60;

      const guidanceByTicker: Record<string, NonNullable<Awaited<ReturnType<typeof repo.getGuidance>>>> = {};
      if (includeGuidance) {
        const gList = await Promise.all(peers.map((p) => repo.getGuidance(p.ticker)));
        peers.forEach((p, idx) => {
          if (gList[idx]) guidanceByTicker[p.ticker] = gList[idx]!;
        });
      }

      const forwardEndMs = includeGuidance
        ? getMaxForwardGuidanceDateMsForPeers(peers, guidanceByTicker, lag)
        : null;
      const timeline = buildMasterWeeklyTimeline(peers, '5y', forwardEndMs);
      const zoomWindow = getInitialZoomWindowForTimeframe(timeline, tf);
      const tickerList = peers.map((p) => p.ticker);

      const panes = (metrics as MetricKey[]).map((metricKey) => {
        const def = getMetricDefinition(metricKey);
        const baseRows = buildAlignedPaneData({
          peers,
          timeline,
          zoomWindow,
          metric: metricKey,
          fairComparison: effectiveFairComparison,
          reportingLagDays: lag,
        });

        const overlaid = includeGuidance
          ? applyMultiPeerGuidanceOverlayToPaneRows({
              rows: baseRows,
              peers,
              guidanceByTicker,
              metric: metricKey,
              fairComparison: effectiveFairComparison,
              reportingLagDays: lag,
            })
          : { rows: baseRows, hasGuidanceSeries: false, guidedTickers: [] as string[] };

        const domains = computePeerAxisDomains(
          overlaid.rows,
          tickerList,
          overlaid.hasGuidanceSeries ? overlaid.guidedTickers : null,
        );

        const compactRows = downsampleArray(overlaid.rows, pointCap).map((row) => {
          const values: Record<string, number | null> = {};
          for (const t of tickerList) {
            const v = row[t];
            values[t] = typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
          }
          return {
            date: row.date,
            isFuture: Boolean(row.isFuture),
            values,
            ...(row.actualDots && Object.keys(row.actualDots).length > 0 ? { actualPeriods: row.actualDots } : {}),
            ...(row.guidMarkers && Object.keys(row.guidMarkers).length > 0
              ? {
                  guidanceMarkers: Object.fromEntries(
                    Object.entries(row.guidMarkers).map(([t, m]) => [
                      t,
                      {
                        periodLabel: m.periodLabel,
                        low: m.low,
                        mid: m.mid,
                        high: m.high,
                        actual: m.actual,
                        verdict: m.verdict,
                        variancePct: m.variancePct,
                      },
                    ]),
                  ),
                }
              : {}),
          };
        });

        return {
          metric: metricKey,
          label: def.label,
          unit: effectiveFairComparison ? '%' : def.unit,
          derivationNote: getMetricDerivationNote(metricKey, lag),
          totalWindowPoints: overlaid.rows.length,
          returnedPoints: compactRows.length,
          hasGuidanceSeries: overlaid.hasGuidanceSeries,
          guidedTickers: overlaid.guidedTickers,
          peerAxisDomains: domains,
          series: compactRows,
        };
      });

      return okJson({
        tickers: tickerList,
        missingTickers,
        timeframe: tf,
        fairComparison: effectiveFairComparison,
        reportingLagDays: lag,
        windowDateRange:
          timeline.length > 0
            ? {
                start: timeline[zoomWindow.start]?.date ?? null,
                end: timeline[zoomWindow.end]?.date ?? null,
              }
            : null,
        panes,
      });
    },
  );

  registerGuidanceAnalyticsReadTools(server, deps);
}
