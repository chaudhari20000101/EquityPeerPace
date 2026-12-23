import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpServerDeps } from './mcpShared.ts';
import { registerStockReadTools } from './readToolsStocks.ts';
import { registerAnalyticsReadTools } from './readToolsAnalytics.ts';

export function registerReadTools(server: McpServer, deps: McpServerDeps): void {
  registerStockReadTools(server, deps);
  registerAnalyticsReadTools(server, deps);
}
