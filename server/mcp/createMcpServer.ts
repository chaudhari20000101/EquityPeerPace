import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  MCP_SERVER_INFO,
  MCP_TOOL_CATALOG_SUMMARY,
  type McpServerDeps,
} from './mcpShared.ts';
import { registerReadTools } from './registerReadTools.ts';
import { registerMarketAndWorkspaceTools } from './registerMarketAndWorkspaceTools.ts';
import { registerWriteAndCommunityTools } from './registerWriteTools.ts';
import { registerResourcesAndPrompts } from './registerResourcesAndPrompts.ts';

export { MCP_SERVER_INFO, MCP_TOOL_CATALOG_SUMMARY };
export type { McpServerDeps };

/**
 * Creates an MCP server exposing all EquityPeerPace read analytics, database queries,
 * Screener market discovery, management guidance analysis, peer list management,
 * and write/upstream-fetch operations (gated by `deps.access.canWrite`).
 */
export function createEquityPeerPaceMcpServer(deps: McpServerDeps): McpServer {
  const server = new McpServer(MCP_SERVER_INFO, {
    capabilities: {
      tools: {},
      resources: {},
      prompts: {},
    },
  });

  registerReadTools(server, deps);
  registerMarketAndWorkspaceTools(server, deps);
  registerWriteAndCommunityTools(server, deps);
  registerResourcesAndPrompts(server, deps);

  return server;
}
