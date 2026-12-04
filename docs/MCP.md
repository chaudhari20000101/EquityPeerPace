# EquityPeerPace — Model Context Protocol (MCP) Guide

**Server Name:** `equitypeerpace-mcp`  
**Protocol:** Model Context Protocol (MCP)  
**Transports:** Stateless Streamable HTTP (`/mcp`) & Local Stdio (`npm run mcp`)  
**Capabilities:** 27 Tools (16 Read-Only + 11 Write/Fetch) · 5 Resources & Templates · 3 Guided Research Prompts

---

## 1. Quick Connect

EquityPeerPace exposes its complete equity analytics engine, database queries, Screener.in market explorer, management guidance tracker, and workspace tools over MCP so any MCP-compatible AI client (Claude Desktop, Cursor, VS Code Copilot, Windsurf, Claude Code, or custom agents) can drive the app directly.

### Option A: Remote Streamable HTTP (`/mcp`) — Recommended

Connect directly to your running EquityPeerPace server URL (either local `http://localhost:3000/mcp` or your deployed Cloud Run / Render / Railway URL `https://<your-app-host>/mcp`).

- **Read-only mode (no key needed):** Connect without an auth header to access all 16 read-only analytical, charting, correlation, guidance, and cached-database tools.
- **Full read + write + live fetch mode:** Set `MCP_API_KEY` in your server environment secrets (Settings → Secrets / `.env`) and pass `Authorization: Bearer <MCP_API_KEY>` (or use an Admin session / verified Admin Firebase ID token).

**Cursor / Windsurf / VS Code (`mcp.json`):**

```json
{
  "mcpServers": {
    "equitypeerpace": {
      "url": "https://<your-app-host>/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_MCP_API_KEY"
      }
    }
  }
}
```

> Omit `"headers"` if you only need read-only access to already-cached stocks and analytics.

**Discovery endpoint:** `GET /api/mcp/info` returns the live tool catalog, transport info, and auth instructions.

---

### Option B: Local Stdio (`npm run mcp`)

When running the repository locally (pointing at your Turso cloud DB or local SQLite file via `.env`), connect Claude Desktop, Cursor, or Claude Code over stdio:

**Claude Desktop (`claude_desktop_config.json`):**

```json
{
  "mcpServers": {
    "equitypeerpace": {
      "command": "npm",
      "args": ["run", "--silent", "mcp"],
      "cwd": "/absolute/path/to/equitypeerpace",
      "env": {
        "TURSO_DATABASE_URL": "libsql://your-db-org.turso.io",
        "TURSO_AUTH_TOKEN": "your-turso-token",
        "GEMINI_API_KEY": "your-gemini-key"
      }
    }
  }
}
```

> Set `"MCP_READ_ONLY": "true"` inside `"env"` if you want local stdio sessions locked to read-only tools.

---

## 2. Complete Tool Catalog (27 Tools)

### Read-Only Tools (16 — Available to All Callers)

| Tool | Purpose |
| :--- | :--- |
| `get_workspace_summary` | Returns database driver, cached stock/list/guidance counts, chart settings summary, and current MCP access level. |
| `list_cached_stocks` | Lists cached stocks with CMP, Market Cap, P/E, ROCE, ROE, TTM metrics, latest quarter, price range, and guidance counts. |
| `get_stock_profile` | Full profile for one cached stock: top ratios, TTM baseline, recent 4 quarters, weekly price history stats, available metrics, and guidance credibility. |
| `get_financial_table` | Extracts any of the 6 Screener.in 1st-level tables (`quarters`, `profitLoss`, `balanceSheet`, `cashFlow`, `ratios`, `shareholdingQuarterly`) with optional row filter and recent column limit. |
| `get_available_metrics` | Lists sector-adapted chart metrics for a ticker basket (e.g., Retail vs. Banks aliases and NPA/CWIP filtering) plus the 24-metric default stack. |
| `get_metric_guide` | Returns definition, formula, investor interpretation, and in-app derivation note for any of the 66+ `MetricKey` parameters. |
| `compare_peers` | Full Peer Comparison Matrix (1 or more stocks, no maximum cap): TTM metrics, 5-tier percentile heatmap, 4-axis Peer Radar, 5-axis Focal vs. Peer Average Radar, guidance credibility, and optional 28-column RFC 4180 CSV export. |
| `compute_price_correlation` | Pairwise weekly price-return Pearson correlation matrix across 2+ stocks (`1Y`, `3Y`, `5Y`, `ALL`) with `basket`, `clustered`, or `avg_corr` ordering and strongest/weakest pair insights. |
| `get_chart_series` | Aligned weekly multi-pane chart series for 1 or more tickers (no maximum cap) across up to 12 metrics with Fair Comparison Mode (0%-indexed), `+45d` reporting lag, multi-peer guidance overlays, and per-peer Y-axis domains. |
| `analyze_guidance` | Full management guidance intelligence: entries, Q1→Q4 revision trails, unit drivers, promise-vs-delivery credibility scorecard, reliability heatmap, drift bias series, projected P&L columns, and archived snapshots. |
| `generate_guidance_prompt` | Generates EquityPeerPace’s structured deep-research prompt for 1–10 stocks so any external AI tool outputs import-ready guidance JSON. |
| `browse_screener_market` | Searches and sorts cached Screener.in industries (~188 sectors). Optional `refresh=true` fetches live (requires write access). |
| `get_screener_industry` | Screens and filters companies inside a Screener.in `/market/...` industry path by Market Cap, P/E, ROCE, NSE-only, and cache status. Optional `refresh=true` fetches live (requires write access). |
| `list_peer_lists` | Lists saved peer lists along with cached-stock coverage and missing tickers. |
| `get_chart_settings` | Returns persisted workspace chart preferences and canonical 24-metric default keys. |
| `list_public_roadmap_and_requests` | Returns sanitized public feature roadmap and public stock fetch request queue (zero PII). |

### Privileged Write & Live-Fetch Tools (11 — Require Auth over HTTP)

| Tool | Purpose |
| :--- | :--- |
| `fetch_stock` | Fetches live Screener.in fundamentals and/or weekly prices (Yahoo → Moneycontrol → Groww) into the shared database (`scope`: `all`, `fundamentals`, or `prices`). |
| `extract_ai_guidance` | Runs server-side Gemini + Google Search management guidance extraction, archiving prior AI snapshots while preserving manual/document entries. |
| `save_manual_guidance` | Parses and merges structured guidance JSON (single stock, ticker map, or array) non-destructively into the shared database. |
| `restore_guidance_snapshot` | Restores an archived pre-refetch AI guidance snapshot while keeping manual/document entries intact. |
| `import_price_csv` | Parses historical Date/Close CSV text into weekly closes and saves to a cached stock. |
| `import_screener_html` | Parses saved Screener.in company HTML into 1st-level financial tables and updates the shared database. |
| `save_peer_list` | Creates or updates a saved peer list (1 or more sanitized NSE/BSE tickers with no maximum cap; `name` up to 140 chars, `sectorTag` up to 100 chars). |
| `delete_peer_list` | Deletes a saved peer list by ID. |
| `update_chart_settings` | Updates chart timeframe, toggles, custom pane stack, or resets to the canonical 24-metric default stack. |
| `submit_feedback` | Submits a structured bug report, feature request, stock fetch request, or guidance correction. |
| `manage_admin_inbox` | Lists or triages Admin Inbox items (`adminStatus`, `roadmapStatus`, `isPublicRoadmap`, `adminReplyNote`). |

---

## 3. MCP Resources & Prompts

### Resources & URI Templates
- `equitypeerpace://workspace/summary` — Live database stats, cached tickers, and chart preferences (JSON).
- `equitypeerpace://metrics/catalog` — Full catalog of 66+ metrics, guides, and the 24 default metric keys (JSON).
- `equitypeerpace://peer-lists` — All saved peer lists (JSON).
- `equitypeerpace://stocks/{ticker}` — Cached profile, TTM fundamentals, recent quarters, and credibility for any cached stock (JSON).
- `equitypeerpace://docs/{doc}` — Live Markdown specifications (`RS`, `FS`, `DS`, `UM`, `TP`, `MCP`).

### Built-In Research Prompts
- `peer-comparison-brief` — End-to-end institutional peer comparison memo across a basket of tickers.
- `guidance-credibility-audit` — Full management promise-vs-delivery, revision trail, and bias/drift audit for a ticker.
- `sector-screening-workflow` — Screener.in industry discovery, screening, and peer basket evaluation workflow.

---

## 4. Security & Safeguards

- **Server-Side Secrets Only:** Database tokens (`TURSO_AUTH_TOKEN`), `GEMINI_API_KEY`, `ADMIN_PASSCODE`, and `MCP_API_KEY` stay strictly on the server and are never returned by MCP tools or resources.
- **Strict Read/Write Separation:** Unauthenticated HTTP `/mcp` callers can only read cached analytics and public workspace views; every upstream scrape, AI extraction, or database write verifies `MCP_API_KEY` (timing-safe comparison) or Admin credentials server-side.
- **Input Validation & Parameterized Queries:** Every tool validates inputs via Zod schemas, sanitizes stock tickers and Screener `/market/` paths against strict allowlists, uses parameterized Drizzle ORM queries, and strips private user metadata from public outputs.
