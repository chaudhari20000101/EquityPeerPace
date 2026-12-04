# EquityPeerPace — Indian Equity Peer Comparison & Management Guidance Workbench

**EquityPeerPace** is an institutional-grade equity peer-comparison and management guidance analysis terminal for Indian listed stocks (NSE/BSE). Compare **1 or more peers** (from single-stock deep dives to 50+ stock sector baskets, with no artificial ticker cap) side-by-side across synchronized multi-pane charts, Screener.in 1st-level financial statements, 4-quarter management guidance reliability & drift tracking, a 5-axis focal-vs-peer fundamental radar, and a D3 weekly price correlation matrix—backed by a shared **SQLite / Turso (libSQL)** cache, **Firebase Auth & Firestore** multi-user peer list galleries, offline **Browser IndexedDB** + portable `.json` persistence, and a built-in **Model Context Protocol (MCP)** server (`equitypeerpace-mcp`).

---

## Key Capabilities

- **Guest Browsing, Lazy-Load Launcher & Always-Available Home Navigation:**
  - Launches cleanly with **zero automatic upstream scraping on page load**. Studies hydrate immediately from shared database / Browser IndexedDB caches.
  - **Guest Mode (`Guest · Sign In`):** Unauthenticated visitors can freely browse all already-fetched stocks (via the filterable **Shared Cached Stocks** table or cached starter templates), charts, peer comparison matrices, guidance reports, and public roadmap/stock-queue boards. Requesting new stock fetches (**Request Fetch**), sending Admin messages/bug reports/feature ideas, and upvoting roadmap items require **Google Sign-In** (or an unlocked Admin session).
  - **Home Navigation & Clean Sign-Out:** A persistent **Home** button in the Top Bar (wordmark click, navbar **Home**, plus **Home** buttons inside Feedback, Market Explorer, and Docs modals) returns directly to the landing page from any view. Both **Google Sign-Out** and **Lock Admin Session** also return automatically to the landing page.
  - **Google Sign-In (Firebase Auth):** Synchronize **My Peer Lists** (`Private` or `Public`), persist per-user chart layouts & preferences across devices (`/userSettings/{uid}`), sync local lists to the cloud, and clone curated baskets from the **Public Community Gallery** (`cloneCount` tracking).
  - **Scalable 250+ Peer Group Directory & Quick Switcher (`PeerGroupDirectory` & `PeerBasketBar`):** Navigate hundreds of peer groups (1-stock to 55+ stock NSE Level-4/Level-5 baskets, with up to 140-char names and 100-char sector tags) via automatic paginated **Table** mode (`25`/page) or **Cards** view, a **Left Sector Facet Sidebar** with live counts, an **A–Z Jump Bar**, **Cache Readiness** filters (`Ready Instant`, `Partial`, `Uncached`, `Pinned`), instant `/` multi-field search, a keyboard-navigable **`Peer Lists (N)` Quick Switcher**, and scrollable large-basket ticker trays.
  - **Curated Starter Sector Templates:** Open `Value Retail`, `IT Services`, `Diagnostics`, or `QSR Chains` from cache (`Open Instant` / `Open Cached`) or route uncached baskets directly to `Request Fetch` / Admin fetch.
- **Shared Database Cache, Role-Gated Admin Refetches & Portable Persistence:**
  - **Shared Backend Database (`server/db/`):** Uses Drizzle ORM + `@libsql/client` supporting **Local SQLite** (`./data/equitypeerpace.db` by default) or **Turso Cloud (libSQL)** (`TURSO_DATABASE_URL`), persisting `stocks`, `stock_guidance`, `guidance_snapshots`, `screener_market_cache`, `peer_lists`, `user_chart_settings`, `app_config`, `feedback_items`, and `feature_upvotes`.
  - **Granular Admin-Only Upstream Refetches:** Refetch **Fundamentals**, **Prices**, **Guidance**, or **All** independently per basket with per-domain timestamps (`fundamentalsFetchedAt`, `pricesFetchedAt`, `aiFetchedAt`) and automatic pre-refetch AI guidance snapshot archiving + restore. Admin access is unlocked via **Verified Google Admin Email** (Firebase ID Token) or **Scrypt Admin Passcode** (`ADMIN_PASSCODE` or first-run in-app setup).
  - **Browser IndexedDB (`equitypeerpace-local-db` v2) & Portable JSON (`schemaVersion: 2`):** One-click **Sync Local → DB**, **Save JSON**, and **Load JSON** (backward-compatible with legacy `PeerPace` v1 snapshots).
- **Screener.in Market & Industry Explorer (`Screener Market`):**
  - Browse **~188 Screener.in `/market/` industries** with live search and sorting (`Total MCap`, `Companies`, `ROCE %`, `Sales Gr %`, `Median P/E`, `1Y Return`).
  - Drill into industry company tables with sortable financial columns, multi-column Min/Max range filters, market-cap quick pills (`>= 500 Cr`, `>= 1000 Cr`, `>= 5000 Cr`), offline **Screener Market HTML Import**, and 1-click basket creation (1 or more tickers, no maximum cap).
- **Side-by-Side Peer Comparison Matrix (`Metrics & Radar` | `Correlation Matrix`):**
  - **Bulk CSV Export (`Export CSV`):** Downloads a UTF-8 BOM RFC 4180 `.csv` grid covering 28 financial, TTM, radar growth/margin, and guidance credibility columns across all active peers (with formula-injection protection).
  - **Basket Percentile Heatmap Toggle (`Heatmap`):** Color-codes matrix cells into 5 accessible quintile tiers (`0–19th` to `80–100th` mid-rank percentile), inverting **P/E** (lower = greener), combining ROCE/ROE percentiles, and leaving CMP unshaded.
  - **5-Axis Focal vs. Peer Group Radar (`PeerRadarChart`):** Recharts radar comparing the focused stock against the **Peer Group Average** (or **All Peers** overlay) across **OPM (%)**, **Sales Growth (YoY %)**, **EPS Growth (YoY %)**, **RoCE (%)**, and **ROE (%)** on a `0–100` normalized scale with raw `%` and delta tooltips.
  - **D3 Historical Price Correlation Matrix (`Correlation Matrix` tab):** Interactive D3.js SVG heatmap computing pairwise Pearson correlations (`-1.00` to `+1.00`) on ISO-week Monday-aligned weekly returns across active peers—supporting **Order** modes (`Basket`, `Clustered` similarity grouping, `Avg r`), **Lookback** windows (`1Y`, `3Y`, `5Y`, `All`), rotated column labels for large multi-ticker baskets (`> 6` stocks), crosshair row/column focus on hover, luminance-aware WCAG text contrast, and **Basket Co-Movement** cards (`Most Correlated Pair`, `Best Diversifier`, `Basket Average Correlation`).
- **Synchronized Multi-Pane Analytics (Sector-Adaptive 24-Metric Default Stack):**
  - Up to **24 full-width chart panes** across 7 categories adapting automatically between banks (`Gross NPA %`, `Net NPA %`) and non-banks (`CWIP`, `Inventory Days`, `Quarterly EV/EBITDA`), with numbered **Pane Quick-Jump Strip**, **Reset Defaults**, searchable `MetricSelectorDropdown` with keyboard shortcuts & **Metric Guide Popups**, inline **"How it's derived"** banners, and **13Q → Next 4Q** smart default zoom.
  - Supports **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, **+45-day Reporting Lag**, Solo focus, **High-Resolution Vector PDF Export (`Export PDF` / `jsPDF`)**, and **Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`)**.
- **Management Guidance Accountability & Structured PDF Reports (10 Fundamental Metrics):**
  - Tracks **Higher-is-Better** (`Sales`, `OPM / NIM %`, `EBITDA`, `Net Profit`, `EPS`, `Capex`) and **Lower-is-Better** (`Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`) metrics with direction-aware verdicts, **Direct vs. Estimated** basis + `Derivation Basis`, **H1/H2 ending-quarter normalization**, dynamic **4-Quarter Reliability Heatmap**, **Guidance Drift Trend**, chronological **Revision Trail Drawer**, pre-refetch **Snapshot History & Restore**, AI extraction, and non-destructive **LLM Prompt & Import**.
  - **Guidance & Revision History PDF Export (`PDF`):** Downloads a structured multi-page **A4 Portrait Vector PDF** (`EquityPeerPace_Guidance_<TICKER>_<YYYY-MM-DD>.pdf`) for the selected company—hydrating the latest archived AI snapshots before compiling Executive Credibility KPIs, Current Guidance Targets & Actual-vs-Promise Ledger, complete Q1→Q4 revision trails, operational drivers, archived snapshots, commentary, and source citations.
- **Built-In Model Context Protocol (MCP) Server (`equitypeerpace-mcp`):**
  - Connect Claude Desktop, Cursor, VS Code Copilot, Windsurf, or custom AI agents over stateless **Streamable HTTP** (`/mcp`, catalog at `GET /api/mcp/info`) or local **stdio** (`npm run mcp`).
  - Exposes **27 tools** (16 read-only cached analytics tools + 11 auth-gated write/scrape/AI tools), **5 resources & URI templates**, and **3 research prompts** with Guest read-only defaults and timing-safe `MCP_API_KEY` / Admin write verification (`MCP_READ_ONLY=true` supported).
- **Community Feedback, Feature Upvoting Roadmap, Stock Queue & Admin Inbox:**
  - Built-in **Feedback** modal (Top Bar & Footer) enabling signed-in users to submit **Bug Reports**, **Feature Requests** (auto-published to the upvotable **Public Roadmap**), **Missing Stock Fetch Requests** (aggregated in the **Stock Request Queue**), **Guidance Corrections**, or **Messages to Admin** with optional session diagnostics, while guests can browse public boards and open already-cached stocks (`Load in Study`).
  - Role-gated **Admin Inbox** tab inside the Admin modal lets administrators filter/respond to submissions, promote items onto roadmap stages (`Under Review`, `Planned`, `In Progress`, `Shipped`), and **1-click Fetch Stock** to resolve queued ticker requests into the shared database.
- **Light / Dark Theme & Built-In Engineering Documentation:**
  - Persistent Light and Dark themes in the Top Bar, plus live in-app **Docs** viewer rendering `RS`, `FS`, `DS`, `UM`, `TP`, and `MCP` directly from `/docs/*.md`.

---

## Documentation Suite

| Document | Scope | Path |
| :--- | :--- | :--- |
| **Requirements Specification (RS)** | Business goals, personas, multi-user, Guest/Auth boundaries & analytical requirements | [`docs/RS.md`](docs/RS.md) |
| **Functional Specification (FS)** | Interactive behavior across workspace views, Cloud galleries, Market Explorer, D3 Matrix & modals | [`docs/FS.md`](docs/FS.md) |
| **Design Specification (DS)** | Architecture, SQLite/Turso & Firestore schemas, IndexedDB v2, math formulas, API endpoints | [`docs/DS.md`](docs/DS.md) |
| **User Manual (UM)** | Operator guide, Guest Mode, Google Sign-In, Screener Market, Admin refetch, Matrix/Radar & troubleshooting | [`docs/UM.md`](docs/UM.md) |
| **Test Plan (TP)** | Full 23-suite automated unit test matrix (`113` tests), E2E test cases, and release gates | [`docs/TP.md`](docs/TP.md) |
| **MCP Guide (MCP)** | Remote Streamable HTTP (`/mcp`) & local `stdio` setup, 27 tools, 5 resources, 3 prompts | [`docs/MCP.md`](docs/MCP.md) |
| **Firestore Security Spec** | Adversarial "Dirty Dozen" invariants for `firestore.rules` & MCP HTTP security boundaries | [`security_spec.md`](security_spec.md) |

---

## Local Setup & Commands

### Prerequisites
- Node.js 20+ and npm

### Install & Run Locally
```bash
npm install
cp .env.example .env                             # Configure GEMINI_API_KEY and VITE_FIREBASE_API_KEY; optional TURSO_DATABASE_URL / ADMIN_PASSCODE / ADMIN_EMAIL / MCP_API_KEY / MCP_READ_ONLY
npm run dev                                      # Runs Express + Vite + Drizzle DB + /mcp on http://localhost:3000
npm run mcp                                      # Optional: starts local stdio MCP server for Claude Desktop / Cursor
```

### Run Unit Tests, Lint & Production Build
```bash
npx --yes tsx --test src/utils/*.test.ts src/lib/*.test.ts server/*.test.ts server/db/*.test.ts server/mcp/*.test.ts firestore.rules.test.ts
npm run lint           # Runs tsc --noEmit
npm run build          # Builds production SPA bundle via Vite
npm start              # Starts production server (NODE_ENV=production node server.ts)
```

---

## Deployment & Hosting Notes

- **Database Flexibility:** By default, EquityPeerPace creates `./data/equitypeerpace.db` automatically (zero external database setup). Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in `.env` to scale seamlessly onto **Turso Cloud (libSQL)** across instances.
- **Secret-Free Firebase Configuration & Guest Mode:** Source control contains **no** Firebase API keys (`firebase-applet-config.json` is excluded via `.gitignore`, with an optional template at `firebase-applet-config.example.json`). Setting `VITE_FIREBASE_API_KEY` in `.env` / hosting secrets pairs automatically with non-secret project defaults in `src/lib/firebaseConfig.ts` to activate Google Sign-In and Firestore `/peerLists`, `/users`, `/userSettings`, and `/admins` (enforced by `firestore.rules`). When `VITE_FIREBASE_API_KEY` is unset, EquityPeerPace degrades cleanly to **Guest Mode** for browsing cached studies while Admin password sessions remain available. Server-side Firebase ID token verification uses public Google JWKS certificates without requiring privileged IAM service-account keys.
- **Google Cloud API Key Hardening:** Restrict your browser `apiKey` in Google Cloud Console (**APIs & Services → Credentials**) by **HTTP Referrers** (your production domain(s) + `http://localhost:3000/*`) and **API Restrictions** (`Identity Toolkit API`, `Token Service API`, `Cloud Firestore API`).

