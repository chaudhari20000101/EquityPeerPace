import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type {
  ChartPaneConfig,
  MetricKey,
  UserChartSettings,
} from '../../src/types/financial.ts';
import {
  DEFAULT_CHART_METRIC_KEYS,
  buildDefaultChartPanes,
} from '../../src/utils/valuation.ts';
import {
  VALID_METRIC_KEY_SET,
  cleanTickersList,
  errText,
  okJson,
  requireWriteAccess,
  type McpServerDeps,
} from './mcpShared.ts';

export function registerWorkspaceTools(server: McpServer, deps: McpServerDeps): void {
  const { repo, access } = deps;

  server.registerTool(
    'list_peer_lists',
    {
      title: 'List Saved Peer Lists',
      description:
        'Returns saved peer lists from the shared database along with how many tickers in each list are already cached.',
      inputSchema: {
        query: z.string().max(80).optional().describe('Optional filter on list name, sector tag, or ticker'),
      },
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async ({ query }) => {
      const [lists, stocks] = await Promise.all([
        repo.getAllPeerLists(),
        repo.getAllStocks(),
      ]);
      const q = (query ?? '').trim().toLowerCase();

      const filtered = lists
        .filter((list) => {
          if (!q) return true;
          return (
            list.name.toLowerCase().includes(q) ||
            (list.sectorTag ?? '').toLowerCase().includes(q) ||
            list.tickers.some((t) => t.toLowerCase().includes(q))
          );
        })
        .map((list) => ({
          ...list,
          cachedTickerCount: list.tickers.filter((t) => Boolean(stocks[t.toUpperCase()])).length,
          missingTickers: list.tickers.filter((t) => !stocks[t.toUpperCase()]),
        }));

      return okJson({
        count: filtered.length,
        peerLists: filtered,
      });
    },
  );

  server.registerTool(
    'save_peer_list',
    {
      title: 'Create or Update Saved Peer List',
      description:
        'Creates or updates a saved peer basket (1 or more NSE/BSE tickers) in the shared database. Requires write access.',
      inputSchema: {
        id: z.string().max(128).optional().describe('Optional existing list ID to update (omit to create new)'),
        name: z.string().min(1).max(140).describe('Peer list name (e.g. "Value Retail India")'),
        tickers: z.array(z.string().min(1).max(30)).min(1).describe('1 or more NSE/BSE tickers'),
        sectorTag: z.string().max(100).optional().describe('Optional sector label'),
        notes: z.string().max(400).optional().describe('Optional study thesis/notes'),
        visibility: z.enum(['public', 'private']).optional().describe('List visibility (default public)'),
        pinned: z.boolean().optional().describe('Pin list to top of gallery'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ id, name, tickers, sectorTag, notes, visibility, pinned }) => {
      const denied = requireWriteAccess(access, 'save_peer_list');
      if (denied) return denied;

      const cleanTickers = cleanTickersList(tickers);
      if (cleanTickers.length === 0) {
        return errText('Provide at least 1 valid stock ticker.');
      }

      const saved = await repo.upsertPeerList({
        ...(id?.trim() ? { id: id.trim() } : {}),
        name: name.trim().slice(0, 140),
        tickers: cleanTickers,
        ...(sectorTag?.trim() ? { sectorTag: sectorTag.trim().slice(0, 100) } : {}),
        ...(notes?.trim() ? { notes: notes.trim().slice(0, 400) } : {}),
        visibility: visibility === 'private' ? 'private' : 'public',
        pinned: Boolean(pinned),
        ownerLabel: access.actorLabel,
      });

      return okJson({ saved: true, peerList: saved });
    },
  );

  server.registerTool(
    'delete_peer_list',
    {
      title: 'Delete Saved Peer List',
      description: 'Deletes a saved peer list by ID from the shared database. Requires write access.',
      inputSchema: {
        id: z.string().min(1).max(128).describe('Peer list ID to delete'),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async ({ id }) => {
      const denied = requireWriteAccess(access, 'delete_peer_list');
      if (denied) return denied;

      const deleted = await repo.deletePeerList(id.trim());
      if (!deleted) {
        return errText(`Peer list '${id}' was not found.`);
      }
      return okJson({ deleted: true, id: id.trim() });
    },
  );

  server.registerTool(
    'get_chart_settings',
    {
      title: 'Get Chart Settings',
      description:
        'Returns persisted workspace chart preferences (configured panes, timeframe, Fair Comparison, Multi Y-Axis, +45d reporting lag, guidance overlay, and whether panes are customized or sector-adaptive defaults).',
      annotations: { readOnlyHint: true, idempotentHint: true },
    },
    async () => {
      const settings = await repo.getChartSettings('default');
      return okJson({
        chartSettings: settings ?? {
          panes: buildDefaultChartPanes(),
          timeframe: '3y',
          fairComparison: true,
          multiYAxis: false,
          reportingLagEnabled: true,
          showGuidanceOverlay: true,
          hasCustomizedPanes: false,
        },
        canonicalDefaultMetrics: DEFAULT_CHART_METRIC_KEYS,
      });
    },
  );

  server.registerTool(
    'update_chart_settings',
    {
      title: 'Update Chart Settings',
      description:
        'Updates workspace chart preferences (timeframe, Fair Comparison, Multi Y-Axis, reporting lag, guidance overlay, custom pane list, or resetToDefaultPanes=true). Requires write access.',
      inputSchema: {
        timeframe: z.enum(['1y', '3y', '5y']).optional(),
        fairComparison: z.boolean().optional(),
        multiYAxis: z.boolean().optional(),
        reportingLagEnabled: z.boolean().optional(),
        showGuidanceOverlay: z.boolean().optional(),
        paneMetrics: z
          .array(z.string().min(1).max(40))
          .min(2)
          .max(48)
          .optional()
          .describe('Optional ordered list of MetricKeys to set as custom chart panes'),
        resetToDefaultPanes: z
          .boolean()
          .optional()
          .describe('When true, restores the canonical 24-metric sector-adaptive default stack'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({
      timeframe,
      fairComparison,
      multiYAxis,
      reportingLagEnabled,
      showGuidanceOverlay,
      paneMetrics,
      resetToDefaultPanes,
    }) => {
      const denied = requireWriteAccess(access, 'update_chart_settings');
      if (denied) return denied;

      const existing = await repo.getChartSettings('default');
      let panes: ChartPaneConfig[] = existing?.panes ?? buildDefaultChartPanes();
      let hasCustomizedPanes = existing?.hasCustomizedPanes ?? false;

      if (resetToDefaultPanes) {
        panes = buildDefaultChartPanes();
        hasCustomizedPanes = false;
      } else if (paneMetrics && paneMetrics.length >= 2) {
        const invalid = paneMetrics.filter((m) => !VALID_METRIC_KEY_SET.has(m));
        if (invalid.length > 0) {
          return errText('One or more paneMetrics are invalid.', { invalid });
        }
        panes = paneMetrics.map((m, idx) => ({
          id: `pane-mcp-${idx + 1}-${m}`,
          metric: m as MetricKey,
        }));
        hasCustomizedPanes = true;
      }

      const next: UserChartSettings = {
        panes,
        timeframe: timeframe ?? existing?.timeframe ?? '3y',
        fairComparison: fairComparison ?? existing?.fairComparison ?? true,
        multiYAxis: multiYAxis ?? existing?.multiYAxis ?? false,
        reportingLagEnabled: reportingLagEnabled ?? existing?.reportingLagEnabled ?? true,
        showGuidanceOverlay: showGuidanceOverlay ?? existing?.showGuidanceOverlay ?? true,
        hasCustomizedPanes,
      };

      const saved = await repo.saveChartSettings(next, 'default');
      return okJson({ saved: true, chartSettings: saved });
    },
  );
}
