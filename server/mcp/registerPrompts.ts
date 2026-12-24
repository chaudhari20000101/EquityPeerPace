import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerMcpPrompts(server: McpServer): void {
  server.registerPrompt(
    'peer-comparison-brief',
    {
      title: 'Peer Comparison Research Brief',
      description:
        'Runs a comprehensive institutional equity peer comparison across cached Indian stocks using compare_peers, compute_price_correlation, get_chart_series, and analyze_guidance.',
      argsSchema: {
        tickers: z.string().describe('Comma-separated NSE/BSE tickers (e.g. "TRENT, V2RETAIL, VMART, STYLEBAAZA")'),
        focalTicker: z.string().optional().describe('Optional focal stock ticker to benchmark against peer average'),
      },
    },
    ({ tickers, focalTicker }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Prepare a concise, institutional-grade Indian equity peer comparison brief for: ${tickers}${
                focalTicker ? ` (focal stock: ${focalTicker})` : ''
              }.`,
              '',
              'Use the EquityPeerPace MCP tools in order:',
              '1. Call `compare_peers` to retrieve TTM financials, valuation multiples, 5-tier percentile heatmap scores, and the 5-axis Focal vs. Peer Average radar.',
              '2. Call `compute_price_correlation` (3Y, clustered) to highlight co-movement and diversification within the basket.',
              '3. Call `get_chart_series` for `["stock_price", "q_sales", "q_opm", "val_q_pe"]` (timeframe `3y`, `fairComparison: true`) to summarize relative trajectory.',
              '4. Call `analyze_guidance` for the focal stock (and peers with recorded guidance) to evaluate forward outlook and management credibility.',
              '5. Present a crisp markdown summary table, key strengths/risks, valuation vs. growth positioning, and any missing cached stocks.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'guidance-credibility-audit',
    {
      title: 'Management Guidance Credibility Audit',
      description:
        'Audits a company’s historical management guidance promise-vs-delivery track record, revision direction, drift bias, and forward P&L projections.',
      argsSchema: {
        ticker: z.string().describe('NSE/BSE stock ticker (e.g. TRENT)'),
      },
    },
    ({ ticker }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Conduct a management guidance credibility audit for ${ticker}.`,
              '',
              '1. Call `get_stock_profile` and `analyze_guidance` for this ticker.',
              '2. Summarize overall hit rate, management style (Conservative / Accurate / Aggressive / Mixed), and quarter-by-quarter reliability heatmap outcomes.',
              '3. Highlight metric-level drift bias (actual minus guided mid %) and any recent guidance raises or cuts across Q1→Q4 calls.',
              '4. Summarize forward projected P&L ranges and underlying unit operating drivers.',
              '5. If no guidance exists yet, offer to run `extract_ai_guidance` or generate a research prompt via `generate_guidance_prompt`.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'sector-screening-workflow',
    {
      title: 'Screener.in Sector Screening Workflow',
      description:
        'Discovers an Indian equity sector on Screener.in, screens top companies by market cap/ROCE/P/E, checks cache coverage, and builds a peer comparison.',
      argsSchema: {
        industryQuery: z.string().describe('Sector or industry keyword (e.g. "Retail", "Diagnostics", "IT", "Banks")'),
        maxPeers: z.string().optional().describe('Target number of top peers to compare (default "4")'),
      },
    },
    ({ industryQuery, maxPeers }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Screen the "${industryQuery}" sector in EquityPeerPace and select up to ${maxPeers || '4'} leading peers.`,
              '',
              '1. Call `browse_screener_market` with `query` to find the matching industry path.',
              '2. Call `get_screener_industry` sorted by `marketCapCr` descending (with `nseOnly: true`) to see top companies and which tickers are already cached.',
              '3. For already-cached tickers, call `compare_peers` immediately; for uncached tickers, report which ones can be fetched via `fetch_stock` (if write access is enabled) or requested via `submit_feedback`.',
            ].join('\n'),
          },
        },
      ],
    }),
  );
}
