import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { GuidanceCredibilitySummary } from '../../src/types/financial.ts';
import {
  computePeerRadarMetrics,
  getLatestTtmBaseline,
} from '../../src/utils/valuation.ts';
import { computeGuidanceCredibility } from '../../src/utils/guidance.ts';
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
  errText,
  okJson,
  resolveCachedPeers,
  summarizeLatestQuarter,
  type McpServerDeps,
} from './mcpShared.ts';
import { registerGuidanceAnalyticsReadTools } from './readToolsAnalyticsGuidance.ts';
import { registerChartSeriesReadTool } from './readToolsChartSeries.ts';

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

  registerChartSeriesReadTool(server, deps);
  registerGuidanceAnalyticsReadTools(server, deps);
}
