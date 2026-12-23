import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { MetricKey } from '../../src/types/financial.ts';
import {
  DEFAULT_CHART_METRIC_KEYS,
  METRIC_CATEGORIES,
  METRIC_OPTIONS,
  buildDefaultChartPanes,
  getAvailableMetricOptions,
  getMetricDefinition,
  getMetricDerivationNote,
} from '../../src/utils/valuation.ts';
import { getMetricGuide } from '../../src/utils/metricGuides.ts';
import {
  VALID_METRIC_KEY_SET,
  errText,
  okJson,
  resolveCachedPeers,
  type McpServerDeps,
} from './mcpShared.ts';

export function registerMetricReadTools(server: McpServer, deps: McpServerDeps): void {
  const { repo } = deps;

  server.registerTool(
    'get_available_metrics',
    {
      title: 'Get Available Chart Metrics',
      description:
        'Lists all chartable metrics available for a given basket of cached tickers (with sector-adaptive labels like Sales vs Revenue or OPM vs Financing Margin) plus the sector-adapted 24-metric default stack.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .optional()
          .describe('Optional cached tickers; if omitted, returns the full global catalog of 66+ metrics'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ tickers }) => {
      if (!tickers || tickers.length === 0) {
        return okJson({
          scope: 'global',
          categories: METRIC_CATEGORIES,
          defaultMetricKeys: DEFAULT_CHART_METRIC_KEYS,
          metrics: METRIC_OPTIONS,
        });
      }

      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length === 0) {
        return errText('None of the requested tickers are cached in the database.', { missingTickers });
      }

      const available = getAvailableMetricOptions(peers);
      const defaultPanes = buildDefaultChartPanes(available);
      return okJson({
        scope: 'basket',
        tickers: peers.map((p) => p.ticker),
        missingTickers,
        defaultPaneCount: defaultPanes.length,
        defaultMetricKeys: defaultPanes.map((p) => p.metric),
        availableCount: available.length,
        metrics: available,
      });
    },
  );

  server.registerTool(
    'get_metric_guide',
    {
      title: 'Get Metric Guide & Formula',
      description:
        'Returns plain-language definition, formula, investor interpretation, and in-app derivation note for a specific metric key or searches across all 66+ metric guides.',
      inputSchema: {
        metricKey: z
          .string()
          .max(40)
          .optional()
          .describe('Exact MetricKey (e.g. val_q_ev_ebitda, q_opm, ratio_roce, shp_fii)'),
        query: z
          .string()
          .max(80)
          .optional()
          .describe('Optional keyword search across metric labels and guides when metricKey is omitted'),
        reportingLagDays: z
          .number()
          .int()
          .min(0)
          .max(90)
          .optional()
          .describe('Reporting lag days used in derivation note explanation (default 45)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ metricKey, query, reportingLagDays }) => {
      const lag = reportingLagDays ?? 45;
      if (metricKey) {
        if (!VALID_METRIC_KEY_SET.has(metricKey)) {
          return errText(`Unknown metricKey '${metricKey}'. Use get_available_metrics to list valid keys.`);
        }
        const key = metricKey as MetricKey;
        const def = getMetricDefinition(key);
        const guide = getMetricGuide(key);
        return okJson({
          metric: def,
          guide,
          derivationNote: getMetricDerivationNote(key, lag),
        });
      }

      const q = (query ?? '').trim().toLowerCase();
      const matches = METRIC_OPTIONS.filter((m) => {
        if (!q) return true;
        const guide = getMetricGuide(m.key);
        return (
          m.key.toLowerCase().includes(q) ||
          m.label.toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          guide.what.toLowerCase().includes(q) ||
          guide.peerCheck.toLowerCase().includes(q) ||
          guide.direction.toLowerCase().includes(q)
        );
      }).map((m) => ({
        key: m.key,
        label: m.label,
        category: m.category,
        unit: m.unit,
        guide: getMetricGuide(m.key),
        derivationNote: getMetricDerivationNote(m.key, lag),
      }));

      return okJson({
        count: matches.length,
        metrics: matches,
      });
    },
  );
}
