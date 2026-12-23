import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { McpServerDeps } from './mcpShared.ts';
import { registerStockWriteTools } from './writeToolsStocks.ts';
import { registerCommunityTools } from './writeToolsCommunity.ts';

export function registerWriteAndCommunityTools(server: McpServer, deps: McpServerDeps): void {
  registerStockWriteTools(server, deps);
  registerCommunityTools(server, deps);
}
