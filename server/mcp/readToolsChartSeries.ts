import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { MetricKey, TimeframeRange } from '../../src/types/financial.ts';
import {
  buildAlignedPaneData,
  buildMasterWeeklyTimeline,
  computePeerAxisDomains,
  getInitialZoomWindowForTimeframe,
  getMetricDefinition,
  getMetricDerivationNote,
} from '../../src/utils/valuation.ts';
import {
  applyMultiPeerGuidanceOverlayToPaneRows,
  getMaxForwardGuidanceDateMsForPeers,
} from '../../src/utils/guidance.ts';
import {
  VALID_METRIC_KEY_SET,
  downsampleArray,
  errText,
  okJson,
  resolveCachedPeers,
  type McpServerDeps,
} from './mcpShared.ts';

export function registerChartSeriesReadTool(server: McpServer, deps: McpServerDeps): void {
  const { repo } = deps;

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
}
