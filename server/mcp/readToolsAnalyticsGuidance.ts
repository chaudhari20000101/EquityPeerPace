import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  computeGuidanceCredibility,
  computeGuidanceDriftSeries,
  computeGuidanceReliabilityHeatmap,
  computeProjectedColumnsFromGuidance,
} from '../../src/utils/guidance.ts';
import {
  buildBatchPeersGuidancePrompt,
  buildSingleStockGuidancePrompt,
} from '../../src/utils/guidancePrompt.ts';
import { sanitizeTicker } from '../screenerParser.ts';
import {
  errText,
  okJson,
  resolveCachedPeers,
  type McpServerDeps,
} from './mcpShared.ts';

export function registerGuidanceAnalyticsReadTools(server: McpServer, deps: McpServerDeps): void {
  const { repo } = deps;

  server.registerTool(
    'analyze_guidance',
    {
      title: 'Analyze Management Guidance, Credibility, Heatmap & Drift',
      description:
        'Returns complete management guidance analysis for a cached stock: entries & revision trails, unit operating drivers, promise-vs-delivery credibility scorecard, reliability heatmap, management bias/drift series, projected forward P&L columns, and archived AI snapshots.',
      inputSchema: {
        ticker: z.string().min(1).max(30).describe('Cached stock ticker (e.g. TRENT)'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ ticker }) => {
      const clean = sanitizeTicker(ticker);
      if (!clean) return errText('Provide a valid stock ticker.');

      const [peer, guidance, snapshots] = await Promise.all([
        repo.getStock(clean),
        repo.getGuidance(clean),
        repo.listGuidanceSnapshots(clean),
      ]);

      if (!peer) {
        return errText(`Stock '${clean}' is not cached in the shared database.`);
      }

      if (!guidance) {
        return okJson({
          ticker: clean,
          companyName: peer.companyName,
          hasGuidance: false,
          message:
            'No management guidance recorded for this stock yet. Use extract_ai_guidance or save_manual_guidance to add guidance.',
          archivedSnapshots: snapshots.map((s) => ({
            id: s.id,
            archivedAt: s.archivedAt,
            entryCount: s.entryCount,
            reason: s.reason,
          })),
        });
      }

      const credibility = computeGuidanceCredibility(peer, guidance);
      const reliabilityHeatmap = computeGuidanceReliabilityHeatmap(peer, guidance);
      const driftSeries = computeGuidanceDriftSeries(peer, guidance);
      const projectedColumns = computeProjectedColumnsFromGuidance(peer, guidance);

      return okJson({
        ticker: clean,
        companyName: peer.companyName,
        hasGuidance: true,
        horizonLabel: guidance.horizonLabel,
        sourceSummary: guidance.sourceSummary,
        extractedAt: guidance.extractedAt,
        aiFetchedAt: guidance.aiFetchedAt ?? null,
        isUserCustomized: Boolean(guidance.isUserCustomized),
        credibility,
        reliabilityHeatmap,
        driftSeries: {
          activeMetrics: driftSeries.activeMetrics,
          totalEvaluatedPoints: driftSeries.totalEvaluatedPoints,
          overallAvgDriftPct: driftSeries.overallAvgDriftPct,
          summaries: driftSeries.summaries,
          points: driftSeries.points,
        },
        projectedColumns,
        entries: guidance.entries,
        drivers: guidance.drivers,
        statements: guidance.statements,
        sources: guidance.sources,
        archivedSnapshots: snapshots.map((s) => ({
          id: s.id,
          archivedAt: s.archivedAt,
          aiFetchedAt: s.aiFetchedAt,
          entryCount: s.entryCount,
          horizonLabel: s.horizonLabel,
          reason: s.reason,
        })),
      });
    },
  );

  server.registerTool(
    'generate_guidance_prompt',
    {
      title: 'Generate External Research Guidance Prompt',
      description:
        'Generates EquityPeerPace’s structured deep-research management guidance prompt for 1 to 10 cached stocks so any external AI research tool can output JSON directly importable via save_manual_guidance.',
      inputSchema: {
        tickers: z
          .array(z.string().min(1).max(30))
          .min(1)
          .max(10)
          .describe('1 to 10 cached stock tickers'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ tickers }) => {
      const { peers, missingTickers } = await resolveCachedPeers(repo, tickers);
      if (peers.length === 0) {
        return errText('None of the requested tickers are cached in the database.', { missingTickers });
      }
      const prompt =
        peers.length === 1
          ? buildSingleStockGuidancePrompt(peers[0])
          : buildBatchPeersGuidancePrompt(peers);
      return okJson({
        mode: peers.length === 1 ? 'single' : 'batch',
        tickers: peers.map((p) => p.ticker),
        missingTickers,
        prompt,
      });
    },
  );
}
