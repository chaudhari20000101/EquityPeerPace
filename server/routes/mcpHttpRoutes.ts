import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Express, Request, Response } from 'express';
import type { AdminAuthService } from '../adminAuth.ts';
import type { DbContext } from '../db/index.ts';
import type { WorkspaceRepository } from '../db/repository.ts';
import { verifyMcpHttpRequest } from '../mcp/auth.ts';
import {
  MCP_SERVER_INFO,
  MCP_TOOL_CATALOG_SUMMARY,
  createEquityPeerPaceMcpServer,
} from '../mcp/createMcpServer.ts';
import type { SharedStockService } from '../stockService.ts';

export interface McpHttpRoutesDeps {
  repo: WorkspaceRepository;
  adminAuth: AdminAuthService;
  stockService: SharedStockService;
  driver: DbContext['driver'];
}

export function registerMcpHttpRoutes(app: Express, deps: McpHttpRoutesDeps): void {
  const { repo, adminAuth, stockService, driver } = deps;

  app.get('/api/mcp/info', (_req: Request, res: Response) => {
    res.json({
      server: MCP_SERVER_INFO,
      httpEndpoint: '/mcp',
      transport: 'streamable-http (stateless)',
      stdioCommand: 'npm run mcp',
      auth: {
        readTools: 'public (guest read-only access)',
        writeTools:
          'Authorization: Bearer <MCP_API_KEY> (or x-mcp-api-key header, or Admin session / Admin Firebase ID token)',
        mcpApiKeyConfigured: Boolean((process.env.MCP_API_KEY ?? '').trim()),
      },
      catalog: MCP_TOOL_CATALOG_SUMMARY,
      toolCount:
        MCP_TOOL_CATALOG_SUMMARY.readTools.length +
        MCP_TOOL_CATALOG_SUMMARY.writeTools.length,
      resourceCount: MCP_TOOL_CATALOG_SUMMARY.resources.length,
      promptCount: MCP_TOOL_CATALOG_SUMMARY.prompts.length,
    });
  });

  app.post('/mcp', async (req: Request, res: Response) => {
    let mcpServer: ReturnType<typeof createEquityPeerPaceMcpServer> | null = null;
    let transport: StreamableHTTPServerTransport | null = null;

    try {
      const access = await verifyMcpHttpRequest(req, adminAuth);
      mcpServer = createEquityPeerPaceMcpServer({
        repo,
        stockService,
        driver,
        access,
      });
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });

      res.on('close', () => {
        void transport?.close();
        void mcpServer?.close();
      });

      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error('[MCP /mcp] request error:', err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal MCP server error.',
          },
          id: null,
        });
      }
      void transport?.close();
      void mcpServer?.close();
    }
  });

  app.get('/mcp', (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed. Use POST /mcp for stateless Streamable HTTP MCP requests.',
      },
      id: null,
    });
  });

  app.delete('/mcp', (_req: Request, res: Response) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed. Stateless /mcp endpoint does not hold server-side sessions.',
      },
      id: null,
    });
  });
}
