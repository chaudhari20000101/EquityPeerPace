# EquityPeerPace — Indian Equity Peer Comparison & Management Guidance Workbench

**EquityPeerPace** is an institutional-grade equity peer-comparison and management guidance analysis terminal for Indian listed stocks (NSE/BSE). Compare **1 or more peers** (from single-stock deep dives to 50+ stock sector baskets, with no artificial ticker cap) side-by-side across synchronized multi-pane charts, Screener.in 1st-level financial statements, 4-quarter management guidance reliability & drift tracking, a 5-axis focal-vs-peer fundamental radar, and a D3 weekly price correlation matrix—backed by a shared **SQLite / Turso (libSQL)** cache, **Firebase Auth & Firestore** multi-user peer list galleries, offline **Browser IndexedDB** + portable `.json` persistence, and a built-in **Model Context Protocol (MCP)** server (`equitypeerpace-mcp`).

---

## Key Capabilities

- **Guest Browsing, Lazy-Load Launcher & Always-Available Home Navigation:**
  - Launches cleanly with **zero automatic upstream scraping on page load**. Studies hydrate immediately from shared database / Browser IndexedDB caches.
  - **Guest Mode (`Guest · Sign In`):** Unauthenticated visitors can freely browse all already-fetched stocks (via the filterable **Shared Cached Stocks** table or cached starter templates), charts, peer comparison matrices, guidance reports, and public roadmap/stock-queue boards. Requesting new stock fetches (**Request Fetch**), sending Admin messages/bug reports/feature ideas, and upvoting roadmap items require **Google Sign-In** (or an unlocked Admin session).
  - **Home Navigation, Notes Hub, Screener & Clean Sign-Out:** Persistent **Home**, **Notes** (with emerald Buy-Zone / blue note count badges), and **Screener** links in the Top Bar plus a sticky **Mobile Bottom Bar** (`<md`: `Home`, `Screener`, `Notes` on Home/hub views; `Home`, `Charts`, `Matrix`, `Notes` inside an active study) keep primary workflows one tap away. Both **Google Sign-Out** and **Lock Admin Session** return automatically to the landing page.
  - **Global Notes & Buy-Zone Hub (`GlobalNotesHub`):** Dedicated cross-basket page consolidating every noted stock regardless of peer list—showing KPIs (**Noted Stocks**, **In Buy Zone**, **High Conviction**, **Avg Exit Upside**), filters (`All`, `In buy zone`, `Within 10% of buy`, `High conviction`, `Bullish`, `Bearish`), sorting, **Add Stock Note** picker across all cached stocks, live inline editor (synced with Peer Matrix and Firestore via `useThesisNotesSync`), **Export CSV**, and lazy **Research Memo PDF** export.
  - **Guidance & Fundamental Screener (`GuidanceScreenerHub` & `FundamentalScreenerView`):** Separate top-level **Screener** tab with a **Guidance | Fundamentals** toggle. **Guidance** mode (default) queries lazy cached `GET /api/guidance/screener` to surface raised guidance and high hit-rate (`≥75%` across `2+` periods) stocks; **Fundamentals** mode instantaneously screens all cached NSE/BSE stocks already in memory (`cachedPeersByTicker`) by **Market Cap**, **CMP**, **Day %**, **P/E**, **RoCE %**, **ROE %**, and guidance coverage with a **Sector dropdown**, collapsible **custom numeric range filters** (`Min RoCE %`, `Min ROE %`, `Max P/E`, `Min MCap ₹ Cr`), 50-row pagination, **multi-select checkboxes** (per-row and select-page) to **Open Study (N)** or **Save as Peer List**, and **1-click Open Study / Add to Notes** actions.
  - **Google Sign-In (Firebase Auth):** Synchronize **My Peer Lists** (`Private` or `Public`), per-user chart layouts & preferences (`/userSettings/{uid}`), **research state** (`/userResearch/{uid}`: custom ratios, saved layouts, collapsed panels, chart events toggle, LLM prompt preferences, Bull/Base/Bear scenario overrides), and **per-stock thesis notes** (`/userResearch/{uid}/theses/{tickerId}`) across devices with live sync status indicators and one-time local-to-cloud seeding, plus **Public Community Gallery** cloning (`cloneCount` tracking).
  - **Scalable 250+ Peer Group Directory & Quick Switcher (`PeerGroupDirectory` & `PeerBasketBar`):** Navigate hundreds of peer groups (1-stock to 55+ stock NSE Level-4/Level-5 baskets, with up to 140-char names and 100-char sector tags) via automatic paginated **Table** mode (`30`/page with **Load more** or **Cards** view), a **Left Sector Facet Sidebar** with live counts, an **A–Z Jump Bar**, **Cache Readiness** filters (`Ready Instant`, `Partial`, `Uncached`, `Pinned`), instant `/` multi-field search, a keyboard-navigable **`Peer Lists (N)` Quick Switcher**, and scrollable large-basket ticker trays.
  - **Curated Starter Sector Templates:** Open `Value Retail`, `IT Services`, `Diagnostics`, or `QSR Chains` from cache (`Open Instant` / `Open Cached`) or route uncached baskets directly to `Request Fetch` / Admin fetch.
- **Shared Database Cache, Role-Gated Admin Refetches & Portable Persistence:**
  - **Shared Backend Database (`server/db/`):** Uses Drizzle ORM + `@libsql/client` supporting **Local SQLite** (`./data/equitypeerpace.db` by default) or **Turso Cloud (libSQL)** (`TURSO_DATABASE_URL`), persisting `stocks`, `stock_guidance`, `guidance_snapshots`, `screener_market_cache`, `peer_lists`, `user_chart_settings`, `app_config`, `feedback_items`, and `feature_upvotes`.
  - **Granular Admin-Only Upstream Refetches:** Refetch **Fundamentals**, **Prices**, **Guidance**, or **All** independently per basket with per-domain timestamps (`fundamentalsFetchedAt`, `pricesFetchedAt`, `aiFetchedAt`) and automatic pre-refetch AI guidance snapshot archiving + restore. Admin access is unlocked via **Verified Google Admin Email** (Firebase ID Token) or **Scrypt Admin Passcode** (`ADMIN_PASSCODE` or first-run in-app setup).
  - **Browser IndexedDB (`equitypeerpace-local-db` v2) & Portable JSON (`schemaVersion: 2`):** One-click **Sync Local → DB**, **Save JSON**, and **Load JSON** (backward-compatible with legacy `PeerPace` v1 snapshots).
- **Screener.in Market & Industry Explorer (`Screener Market`):**
  - Browse **~188 Screener.in `/market/` industries** with live search and sorting (`Total MCap`, `Companies`, `ROCE %`, `Sales Gr %`, `Median P/E`, `1Y Return`).
  - Drill into industry company tables with sortable financial columns, multi-column Min/Max range filters, market-cap quick pills (`>= 500 Cr`, `>= 1000 Cr`, `>= 5000 Cr`), offline **Screener Market HTML Import**, and 1-click basket creation (1 or more tickers, no maximum cap).
- **Sticky Quick Section Jump Bar & Collapsible Panels:** Navigate long multi-pane workspaces instantly via a sticky jump bar directly below the Top Bar showing live section counts, active scroll-spy state, smooth auto-expand scrolling, and **Expand All / Collapse All** controls persisted in `localStorage`.
- **Side-by-Side Peer Comparison Matrix (`Metrics & Radar` | `Valuation vs Growth` | `Bull / Base / Bear` | `Relative Ratio` | `Cash & WC` | `Thesis & Memo` | `Correlation Matrix`):**
  - **Bulk CSV Export (`Export CSV`):** Downloads a UTF-8 BOM RFC 4180 `.csv` grid covering 28 financial, TTM, radar growth/margin, and guidance credibility columns across all active peers (with formula-injection protection).
  - **Basket Percentile Heatmap & Inline Conviction Badges:** Color-codes matrix cells into 5 accessible quintile tiers (`0–19th` to `80–100th` mid-rank percentile), inverting **P/E** (lower = greener), combining ROCE/ROE percentiles, leaving CMP unshaded, and displaying subtle inline conviction badges (`H` / `M` / `L` / `W`) beside tickers.
  - **5-Axis Focal vs. Peer Group Radar (`PeerRadarChart`):** Recharts radar comparing the focused stock against the **Peer Group Average** (or **All Peers** overlay) across **OPM (%)**, **Sales Growth (YoY %)**, **EPS Growth (YoY %)**, **RoCE (%)**, and **ROE (%)** on a `0–100` normalized scale with raw `%` and delta tooltips.
  - **Valuation vs. Growth Scatter Quadrant (`ValuationGrowthScatter`):** Interactive scatter plot with 15 selectable X/Y metrics (Valuation, Growth, Profitability), 5 presets (`P/E vs Sales YoY`, `Fwd P/E vs Guided Sales`, `EV/EBITDA vs OPM %`, `P/B vs ROE %`, `P/E vs 3Y PAT CAGR`), basket median crosshairs, labeled quadrants, `sqrt(Market Cap)` bubble sizing, omitted-ticker readout, click-to-focus peer selection, and CSV export.
  - **Bull / Base / Bear Forward Valuation Scenarios (`ScenarioValuationTable`):** Pre-filled from management guidance (with 3Y CAGR fallback), supporting `Forward P/E` and `Forward EV/EBITDA` exit modes (excluding banks/NBFCs in EV/EBITDA mode), inline editable growth % and exit multiple overrides (localStorage + cross-device Firestore sync with status badge), CMP-vs-range bar, Risk/Reward ratio, reset buttons, CSV export, and landscape PDF export (`jsPDF`).
  - **Relative Ratio Chart (`RelativeValuationChart`):** Plots historical `Stock A ÷ Stock B` valuation multiple ratios across **P/E**, **EV/EBITDA**, **P/B**, and **MCap/Sales** with A↔B swap, `1Y`/`3Y`/`5Y`/`All` lookbacks, `Median` / `±1σ` / `1.0x` parity lines, Z-score & `% vs Median` KPI strip, reporting-lag alignment, and CSV export.
  - **Cash Conversion & Working Capital Efficiency (`CashConversionPanel`):** Sortable latest-FY table (`CFO`, `Capex*`, `FCF`, `CFO/EBITDA %`, `CFO/PAT %`, `3Y Avg CFO/PAT`, `FCF/PAT %`, `Debtor`, `Inventory`, `Payable`, `CCC` with YoY Δ, `WC Days`, excluding banks/NBFCs from WC benchmarks), peer bar benchmark chart, focal stock multi-year CFO/Capex/FCF + CCC trend chart, and CSV export.
  - **Stock Thesis & Research Memo (`ThesisMemoPanel`):** Conviction tracker (`High` / `Medium` / `Low` / `Watchlist` / `None`), stance (`Bullish` / `Neutral` / `Bearish`), Buy Zone & Exit Target alerts with live `%` distance to CMP, Bear/Base/Bull quick-fill target buttons, search/filters, inline `Clear? Yes/No` confirmation, structured Core Thesis / Catalysts / Risks notes (shared single source of truth with **Global Notes Hub**, localStorage + per-ticker Firestore sync with status badge), live scenario & guidance context strip, basket CSV export, and lazy one-page per-stock **Research Memo PDF** export (`jsPDF`).
  - **D3 Historical Price Correlation Matrix (`Correlation Matrix` tab):** Interactive D3.js SVG heatmap (explicitly importing `d3-transition` for production Rollup/Rolldown safety) computing pairwise Pearson correlations (`-1.00` to `+1.00`) on ISO-week Monday-aligned weekly returns across active peers—supporting **Order** modes (`Basket`, `Clustered` similarity grouping, `Avg r`), **Lookback** windows (`1Y`, `3Y`, `5Y`, `All`), rotated column labels for large multi-ticker baskets (`> 6` stocks), crosshair row/column focus on hover, luminance-aware WCAG text contrast, and **Basket Co-Movement** cards (`Most Correlated Pair`, `Best Diversifier`, `Basket Average Correlation`).
- **Synchronized Multi-Pane Analytics (Sector-Adaptive 24-Metric Default Stack):**
  - Up to **24 full-width chart panes** across 7 categories adapting automatically between banks (`Gross NPA %`, `Net NPA %`) and non-banks (`CWIP`, `Inventory Days`, `Quarterly EV/EBITDA`), with numbered **Pane Quick-Jump Strip**, per-pane **Minimize / Expand**, **Reset Defaults**, searchable `MetricSelectorDropdown` with keyboard shortcuts & **Metric Guide Popups**, inline **"How it's derived"** banners, and **13Q → Next 4Q** smart default zoom.
  - **Historical Valuation Bands (`Bands: On/Off`):** Median (`P50`), `+1σ`, and `-1σ` horizontal reference lines with compact summary strips (`Curr`, `Med`, `-1σ`, `+1σ`, `Z-score`) on supported historical and forward valuation panes.
  - **Custom Formula Ratios (`Custom Ratio`) & Saved Chart Layouts (`Layouts`):** Sandboxed recursive-descent AST formula builder (zero `eval`/`new Function`) with templates, metric chips, live peer preview, and `Custom Ratios` category across dropdowns/charts/PDF/HTML exports; plus built-in and user-saved chart layouts persisted locally.
  - **Inline Earnings & Guidance Revision Markers (`Events: On/Off`):** Toggleable vertical dashed event pins aligned to visible weekly timeline dates (`↑`, `↓`, `↔`, `→`) with hover details inside chart tooltips.
  - Supports **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, **+45-day Reporting Lag**, Solo focus, smooth fade/scale CSS transitions on timeframe switching and peer visibility toggles (`prefers-reduced-motion` safe), **High-Resolution Vector PDF Export (`Export PDF` / `jsPDF`)**, and **Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`)**.
- **Management Guidance Accountability, Cross-Peer Scorecard & Sector LLM Prompts (10 Fundamental Metrics):**
  - Tracks **Higher-is-Better** (`Sales`, `OPM / NIM %`, `EBITDA`, `Net Profit`, `EPS`, `Capex`) and **Lower-is-Better** (`Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`) metrics with direction-aware verdicts, **Direct vs. Estimated** basis + `Derivation Basis`, **H1/H2 ending-quarter normalization**, dynamic **4-Quarter Reliability Heatmap**, **Guidance Drift Trend**, chronological **Revision Trail Drawer**, pre-refetch **Snapshot History & Restore**, AI extraction, and non-destructive **LLM Prompt & Import**.
  - **Cross-Peer Beat/Miss Scorecard (`Peer Cards` | `Cross-Peer Scorecard`):** Compares reliability tier, Hit Rate %, Beat/In-Range/Miss counts, Avg Drift %, management style, per-metric verdict cells, clickable 4Q trail strip, and forward sales revision arrows with filtering and sorting.
  - **Sector-Specific External LLM Prompt Templates & Auto-Advance Queue:** Supports **Auto-Detect** plus **10 Indian equity sector archetypes** (including Pharma/Healthcare, FMCG/Staples, Auto/Mobility, and Infra/Energy/Capital Goods) with configurable `2Y`/`3Y` horizon, simple-math derivation toggle, 4Q promise-vs-delivery toggle, and custom analyst focus notes persisted locally. After importing JSON, the modal **stays open**, marks imported stocks `(imported)` alongside `(guided)` records, tracks `X / Y guided`, and auto-advances to the next unguided peer (toggle persisted in `localStorage`) with quick `Back` / `Next` controls.
  - **Guidance & Revision History PDF Export (`PDF`):** Downloads a structured multi-page **A4 Portrait Vector PDF** (`EquityPeerPace_Guidance_<TICKER>_<YYYY-MM-DD>.pdf`) for the selected company—hydrating the latest archived AI snapshots before compiling Executive Credibility KPIs, Current Guidance Targets & Actual-vs-Promise Ledger, complete Q1→Q4 revision trails, operational drivers, archived snapshots, commentary, and source citations.
- **Screener-Style Financial Statements (`Abs` / `YoY %` / `QoQ %` + CSV):**
  - View 1st-level Screener tables across 6 tabs with **Abs / YoY % / QoQ %** growth toggles (basis-point `pp` deltas on `%` rows, `NM` zero-base guards, momentum color-coding), up to 3 forward projected FY columns, and per-table CSV exports matching the active mode.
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
| **Test Plan (TP)** | Full 35-suite automated unit test matrix (`167` tests), Playwright E2E smoke suite, and release gates | [`docs/TP.md`](docs/TP.md) |
| **MCP Guide (MCP)** | Remote Streamable HTTP (`/mcp`) & local `stdio` setup, 27 tools, 5 resources, 3 prompts | [`docs/MCP.md`](docs/MCP.md) |
| **Firestore Security Spec** | Adversarial invariants (incl. `/userResearch` & `/theses`) for `firestore.rules` & MCP HTTP security boundaries | [`security_spec.md`](security_spec.md) |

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
npm run test:unit      # Runs 35 unit test suites (167 tests)
npm run test:e2e       # Runs Playwright desktop + mobile smoke tests against running server
npm run lint           # Runs tsc --noEmit
npm run build          # Builds production SPA bundle via Vite
npm start              # Starts production server (NODE_ENV=production node server.ts)
```

---

## Deployment & Hosting Notes

- **Database Flexibility & Cross-Device Personalization:** By default, EquityPeerPace creates `./data/equitypeerpace.db` automatically (zero external database setup). Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in `.env` to scale seamlessly onto **Turso Cloud (libSQL)** across instances. Analyst personalization (custom formula ratios, saved chart layouts, collapsed panels, chart events toggle, Bull/Base/Bear overrides, stock thesis memos, and LLM prompt preferences) always saves locally in `localStorage` and automatically syncs per signed-in user to Firestore (`/userResearch/{uid}` and `/userResearch/{uid}/theses/{tickerId}`) with debounced writes and one-time local-to-cloud seeding.
- **Secret-Free Firebase Configuration & Guest Mode:** Source control contains **no** Firebase API keys (`firebase-applet-config.json` is excluded via `.gitignore`, with an optional template at `firebase-applet-config.example.json`). Setting `VITE_FIREBASE_API_KEY` in `.env` / hosting secrets pairs automatically with non-secret project defaults in `src/lib/firebaseConfig.ts` to activate Google Sign-In and all 6 Firestore collections (`/peerLists`, `/users`, `/userSettings`, `/userResearch`, `/userResearch/{uid}/theses`, and `/admins`, enforced by `firestore.rules`). When `VITE_FIREBASE_API_KEY` is unset, EquityPeerPace degrades cleanly to **Guest Mode** for browsing cached studies while Admin password sessions remain available. Server-side Firebase ID token verification uses public Google JWKS certificates without requiring privileged IAM service-account keys.
- **Google Cloud API Key Hardening:** Restrict your browser `apiKey` in Google Cloud Console (**APIs & Services → Credentials**) by **HTTP Referrers** (your production domain(s) + `http://localhost:3000/*`) and **API Restrictions** (`Identity Toolkit API`, `Token Service API`, `Cloud Firestore API`).

