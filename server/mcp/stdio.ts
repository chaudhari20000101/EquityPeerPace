import 'dotenv/config';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createDbContext } from '../db/index.ts';
import { WorkspaceRepository } from '../db/repository.ts';
import { SharedStockService } from '../stockService.ts';
import { resolveStdioAccessContext } from './auth.ts';
import { createEquityPeerPaceMcpServer } from './createMcpServer.ts';

async function main(): Promise<void> {
  // Important: MCP stdio transport uses stdout exclusively for JSON-RPC frames.
  // Redirect console.log to stderr so any dependency logging never corrupts MCP framing.
  console.log = (...args: unknown[]) => {
    console.error(...args);
  };

  const dbCtx = await createDbContext();
  const repo = new WorkspaceRepository(dbCtx.db);
  const stockService = new SharedStockService(repo);
  const access = resolveStdioAccessContext();

  const server = createEquityPeerPaceMcpServer({
    repo,
    stockService,
    driver: dbCtx.driver,
    access,
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(
    `[equitypeerpace-mcp] stdio server ready (db=${dbCtx.driver}, access=${access.actorLabel})\n`,
  );
}

main().catch((err) => {
  process.stderr.write(
    `[equitypeerpace-mcp] fatal startup error: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`,
  );
  process.exit(1);
});
