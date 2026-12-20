# EquityPeerPace — Design Specification (DS)

**Document ID:** EPP-DS-001  
**Version:** 3.1  
**Product:** EquityPeerPace  
**Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts 3, D3.js 7, jsPDF, Express.js, Model Context Protocol (`@modelcontextprotocol/sdk`), Drizzle ORM + libSQL (SQLite / Turso), Firebase Auth & Firestore, Cheerio

---

## 1. System Architecture

EquityPeerPace uses a **Shared-Cache Hybrid Architecture** combining instant client-side IndexedDB caching, multi-user **Firebase Auth & Cloud Firestore** peer list synchronization, and a persistent **Express + Drizzle ORM (SQLite / Turso libSQL)** backend that gates live upstream market/Screener/Gemini scraping behind **Admin RBAC** and gates user submissions/upvotes behind **Authenticated User verification** while allowing fast zero-scrape Guest reads for all visitors.

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        EquityPeerPace Browser SPA                          │
│                                                                            │
│  TopBar (Home · Notes+Badge · Screener) ──► Home / Notes / Screener        │
│  MobileBottomBar (sticky <md: Home · Charts · Matrix · Notes / Screener)   │
│  SectionJumpBar (sticky top-14, live counts, scroll-spy, expand/collapse)  │
│  App.tsx + useThesisNotesSync + appWorkspaceHelpers (Lazy modals & PDFs)   │
│             + AuthContext (firebaseConfig.ts env + public defaults)        │
│             + AdminAccessModal (Session, Passcode/Google Owner, Inbox)     │
│             + CommunityFeedbackModal (Login-gated Submit / Roadmap / Queue)│
│             + ThemeContext + DocumentationModal (/docs/*.md via React AST) │
│                                                                            │
│  GlobalNotesHub (Lazy cross-basket KPI · Filters · Editor · CSV · PDF)     │
│  GuidanceScreenerHub (Lazy · GET /api/guidance/screener · Raised/High-Hit) │
│  PeerStudyLauncher ◄──► Cloud & Local Persistence Layer                    │
│  ├── PeerGroupDirectory (250+ lists · Table/Cards · Sector Rail · A–Z)     │
│  └── PeerBasketBar (Searchable Quick Switcher · Scrollable 1+ Stock Tray)  │
│                         ├── Shared Server Hydration (/api/workspace/bootstrap)
│                         ├── Firebase Auth + Firestore (6 Collections:        │
│                         │   /users, /userSettings, /peerLists, /admins,      │
│                         │   /userResearch/{uid}, .../theses/{tickerId})      │
│                         ├── IndexedDB v2 (equitypeerpace-local-db)         │
│                         ├── localStorage (guidance + 7 v1 mirror/pref keys)  │
│                         ├── Portable Workspace .json (schemaVersion: 2)    │
│                         ├── Read-Only HTML Snapshot (Share HTML)           │
│                         └── Vector PDF Reports (Charts/Guidance/Scenarios/Memo)
│                                                                            │
│  Analytical Views (Pure Derived Logic in src/utils/*.ts)                   │
│   ├── utils/valuation.ts (45) → valuation/ (metricSpecs 994 ·              │
│   │   tableHelpers 404 · timelineAndZoom 304 · valuationSeries 1,086)      │
│   ├── utils/guidance.ts (64) → guidance/ (guidanceMeta 426 ·               │
│   │   guidanceScoring 927 · guidanceProjection 560 ·                       │
│   │   guidanceChartOverlays 723 · guidanceStorage 516)                     │
│   ├── MultiPaneCharts (Bands · Custom Formulas · Layouts · Events · PDF)   │
│   │   └── charts/ (PaneVerticalScrollbar · ChartTooltipContent ·           │
│   │       ChartLayoutsPopover · ChartLegendToolbar · ChartPaneCard)        │
│   ├── hooks/ (useChartPaneActions · useGuidanceCrudHandlers · useThesisNotesSync) │
│   ├── AppModals (8 lazy modals) · FundamentalScreenerView                  │
│   ├── PeerComparisonMatrix (7 Tabs: Metrics|Scatter|Scenarios|Rel|Cash|Memo|r)
│   │    ├── Metrics Table + Heatmap + Conviction Badges + 28-Col CSV Export │
│   │    ├── PeerRadarChart (5-Axis Recharts: Focal vs. Peer Avg / All Peers)│
│   │    ├── ValuationGrowthScatter (15 Metrics · 5 Presets · Medians · CSV) │
│   │    ├── ScenarioValuationTable (Bull/Base/Bear · Sync · P/E & EV · PDF) │
│   │    ├── RelativeValuationChart (A÷B Ratio · ±1σ Bands · Swap · CSV)     │
│   │    ├── CashConversionPanel (CFO/FCF/CCC Table + Bar + Trend + CSV)     │
│   │    ├── ThesisMemoPanel (Lazy · Quick-Fill Targets · Filters · PDF)     │
│   │    └── PriceCorrelationMatrix (D3 v7 + d3-transition · Clustering)     │
│   ├── GuidanceSection (Cards/Scorecard + Heatmap + Drift + 10-Sector LLM)  │
│   ├── ScreenerMarketExplorerModal (~188 Industries + Range Filters)        │
│   └── ScreenerTables (Abs / YoY % / QoQ % + pp deltas + CSV + 3Y Proj P&L) │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ REST JSON + Admin Bearer / Streamable HTTP MCP
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                  Express Server + Drizzle ORM (Port 3000)                  │
│  • Shared DB (server/db/): Local SQLite (./data/equitypeerpace.db)         │
│    or Turso Cloud (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN)                  │
│  • Admin & MCP Auth (server/adminAuth.ts, server/mcp/auth.ts):             │
│    Firebase Google JWKS · Scrypt Token · Timing-Safe MCP_API_KEY           │
│  • MCP Server (server/mcp/): /mcp Streamable HTTP · /api/mcp/info · stdio  │
│    (27 Tools · 5 Resources & Templates · 3 Research Prompts)               │
│  • Upstream Engines: Screener Parser · Yahoo→Moneycontrol→Groww · Gemini   │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Data Models, Databases & Persistence Design

### 2.1 Shared Server SQLite / Turso Schema (`server/db/schema.ts`)

| Table | Primary Key | Purpose & Key Columns |
| :--- | :--- | :--- |
| `stocks` | `ticker` | Shared stock payload (`screener_json`, `weekly_prices_json`, `latest_price`, `data_source`, `price_source`) + independent domain timestamps (`fundamentals_fetched_at`, `prices_fetched_at`, `fetched_at`) |
| `stock_guidance` | `ticker` | Per-stock `guidance_json` (entries & drivers tagged with `origin: 'ai_web' \| 'manual' \| 'document'`) + `ai_fetched_at` + `updated_at` |
| `guidance_snapshots` | `id` | Automatic pre-refetch AI guidance archives (`ticker`, `snapshot_json`, `ai_fetched_at`, `archived_at`, `entry_count`, `reason`), indexed by `(ticker, archived_at DESC)` |
| `screener_market_cache` | `cache_key` | Cached Screener.in `/market/` directory (`kind: 'directory'`) and industry company lists (`kind: 'industry'`) |
| `peer_lists` | `id` | Shared fallback peer lists (`owner_id`, `owner_label`, `name`, `tickers_json`, `visibility`, `pinned`, `source_industry_path`, timestamps) |
| `user_chart_settings` | `user_id` | Default workspace chart preferences for unauthenticated / server-only usage |
| `app_config` | `key` | Server metadata & first-run claimed admin `scrypt` credential hash (`admin_credential_scrypt_v1`) |
| `feedback_items` | `id` | Community bug reports, feature requests, missing stock requests, guidance corrections, & admin messages (`admin_status`, `roadmap_status`, `is_public_roadmap`, `upvote_count`, `request_count`, `admin_reply_note`, optional `diagnostics_json`) |
| `feature_upvotes` | `id` | Per-voter upvote dedup table (`${itemId}:${voterKey}` composite PK preventing duplicate upvotes) |

### 2.2 Multi-User Cloud Firestore Schema (`firebase-blueprint.json` & `firestore.rules`)

| Collection Path | Access Boundary | Document Shape |
| :--- | :--- | :--- |
| `/users/{userId}` | Strictly Owner or verified Admin (`list: false`, PII-isolated) | `{ uid, displayName, email, photoURL?, createdAt, updatedAt }` |
| `/userSettings/{userId}` | Strictly Owner-only (`ownerId == userId == request.auth.uid`) | `{ ownerId, timeframe, fairComparison, multiYAxis, reportingLagEnabled, showGuidanceOverlay, paneMetrics (1..48), updatedAt }` |
| `/peerLists/{listId}` | `public` readable by all; `private` strictly Owner/Admin; `cloneCount == 0` on create; owner edit OR public `+1 cloneCount` increment on update | `{ id, ownerId, ownerName, name (1..140), tickers (1+, no max cap), sectorTag? (0..100), notes? (0..400), sourceIndustryPath?, sourceIndustryName?, visibility ('public' \| 'private'), pinned, cloneCount, createdAt, updatedAt }` |
| `/admins/{userId}` | Admin-managed (`create/delete: isAdmin()`, `list: false`, prevents self-escalation) | `{ uid, grantedAt }` |
| `/userResearch/{userId}` | Strictly Owner-only (`list: false`; native Maps & Lists, zero `JSON.stringify` blobs) | `{ ownerId, customMetrics (≤30), savedLayouts (≤30), collapsedSections (≤8 keys), showChartEvents, promptPrefs, scenarioOverrides (≤200 keys), updatedAt }` |
| `/userResearch/{userId}/theses/{tickerId}` | Strictly Owner-only (`list: isOwner(userId)`, zero `get()` reads; `sanitizeTickerDocId`) | `{ ownerId, tickerId, ticker, conviction, stance, targetBuyPrice, targetExitPrice, thesis (≤4000), catalysts (≤2000), risks (≤2000), updatedAt }` |

### 2.3 Browser IndexedDB Schema (`equitypeerpace-local-db`, Version 2)

| Object Store | Key Path | Stored Record Structure | Purpose |
| :--- | :--- | :--- | :--- |
| `peers` | `ticker` | `{ ticker, peer: CompanyPeerData, savedAt }` | Local offline mirror of 5Y weekly prices & 6 Screener tables |
| `workspaceMeta` | `id` | `{ id: "active-workspace", activeTickers: string[], lastSavedAt, schemaVersion: 2 }` | Restores active peer basket ordering on restart |
| `savedPeerLists` | `id` | `SavedPeerList` | Local peer study lists with legacy merge & cloud sync support |
| `marketCache` | `id` | `{ id: 'directory' \| 'industry:...', payload, savedAt }` | Local cache of Screener.in `/market/` directory & industry company lists |

- **Legacy Migrations:** Automatically migrates `peerpace-local-db` → `equitypeerpace-local-db` and `peerpace:guidance:v2` / `peerlens:guidance:v2` → `equitypeerpace:guidance:v2`.
- **Local Mirror & Cross-Device Sync Keys (`localStorage` ↔ `/userResearch/{uid}`):**
  Every key below writes immediately to `localStorage` for instant load and offline resilience, and syncs per signed-in user via debounced Firestore patches (`1000ms`–`1200ms`) with one-time local→cloud seeding on first sign-in (`AuthContext.tsx`, `firebasePayloads.ts`):
  - `equitypeerpace.customMetrics.v1` — User-defined custom AST formula ratios (`chartEnhancements.ts`).
  - `equitypeerpace.chartLayouts.v1` — Saved custom multi-pane chart layouts (`chartEnhancements.ts`).
  - `equitypeerpace.collapsedSections.v1` — Collapsible section panel states (`chartEnhancements.ts`).
  - `equitypeerpace.chartEvents.v1` — Inline earnings & guidance revision events toggle (`valuationScenarios.ts`).
  - `equitypeerpace.scenarios.v1` — Bull / Base / Bear growth % and exit multiple overrides (`valuationScenarios.ts`).
  - `equitypeerpace.thesis.v1` — Per-stock conviction, stance, price targets, and thesis/catalyst/risk notes (`researchThesis.ts`).
  - `equitypeerpace.promptPrefs.v1` — External LLM sector template archetype, horizon, derivation, and custom focus preferences (`ExternalLlmPromptModal.tsx`).
  - `equitypeerpace.llmAutoAdvance.v1` — Toggle preference (default `1` / ON) controlling auto-advance to the next unguided peer after single-stock JSON import (`ExternalLlmPromptModal.tsx`).
- **Portable Workspace Snapshot (`schemaVersion: 2`):** `{ app: "EquityPeerPace", schemaVersion: 2, exportedAt, activeTickers, peers, guidanceByTicker, savedPeerLists }`, maintaining full backward compatibility with v1 and legacy `PeerPace` exports.

---

## 3. Backend API & Role Verification (`server.ts`, `server/adminAuth.ts`)

### 3.1 Admin & Authenticated User Verification Strategy
1. **Admin Verification (`verifyAdminRequest`):**
   - **Firebase Google Admin ID Token:** Verified via `firebase-admin/auth` using Google public JWKS certificates (project ID resolved via `FIREBASE_PROJECT_ID` / `VITE_FIREBASE_PROJECT_ID` / `GOOGLE_CLOUD_PROJECT` or non-secret default, zero privileged IAM keys required; enforces `email_verified === true` and `ADMIN_EMAIL` / bootstrapped owner email).
   - **Scrypt Passcode Token:** Compares against `ADMIN_PASSCODE` env var or first-run claimed scrypt hash stored in `app_config`, issuing an HMAC-SHA256 signed `12h` Bearer token (`role: 'admin'`).
2. **Authenticated User Verification (`verifyAuthenticatedUser`):**
   - Accepts either any valid Firebase Authentication user ID token (resolving `uid`, `email`, `name`, `isAdmin`) OR an unlocked Admin session (`uid: 'admin_session'`), returning `null` for unauthenticated guests.
   - Ensures all mutations on `/api/feedback` and `/api/roadmap/:id/upvote` derive `authorUid` and `voterKey` exclusively from the verified identity rather than trusting spoofable client headers.
3. **Secret-Free Firebase Client Config (`src/lib/firebaseConfig.ts`):**
   - Combines runtime `VITE_FIREBASE_API_KEY` (or optional gitignored local JSON loaded via `import.meta.glob`) with non-secret `DEFAULT_FIREBASE_PUBLIC_CONFIG`, cleanly returning `{ config: null, isConfigured: false }` to degrade gracefully to Guest Mode when no browser API key is present.

### 3.2 Key Express Endpoints

| Method & Route | Auth | Purpose |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Server & database driver health check (`local_sqlite` \| `turso`) |
| `GET /api/workspace/bootstrap` | Public *(Guest OK)* | Zero-scrape hydration of cached stocks, guidance, lists, settings, and admin status |
| `GET /api/admin/status` · `POST /api/admin/bootstrap` · `POST /api/admin/login` | Public / Claim | Admin auth status check, first-run passcode claim, or passcode login |
| `POST /api/db/import-local` | **Admin** | One-click migration of Browser IndexedDB stocks, guidance & lists into shared SQLite/Turso |
| `POST /api/stock/refetch` | **Admin** | Granular refetch (`scope: 'fundamentals' \| 'prices' \| 'guidance' \| 'all'`) preserving other domains & archiving prior AI guidance |
| `POST /api/peer` · `POST /api/peers` · `POST /api/guidance` | **Admin** *(live)* | Live Screener/price/Gemini fetching (cached reads stay open for Guests) |
| `GET /api/stocks/:ticker/guidance/snapshots` · `POST .../restore` | Public / **Admin** | Inspect archived AI guidance snapshots and restore any previous version |
| `PUT /api/stocks/:ticker/guidance/manual` | Public | Save manual/document guidance entries & drivers non-destructively |
| `POST /api/peers/import-html` · `POST /api/peer/import-price-csv` | Public | Offline Screener.in HTML parser and multi-format historical price CSV parser |
| `GET /api/screener/market` · `GET /api/screener/market/industry` · `POST .../import-html` | Public *(cached)* | Screener.in `/market/` directory & industry constituent tables (respects `refresh` Admin gating) |
| `GET/POST/DELETE /api/peer-lists` · `GET/PUT /api/settings` | Public | Shared DB fallback endpoints for peer lists and default chart settings |
| `GET /api/roadmap` · `GET /api/stock-requests` | Public *(Guest OK)* | PII-stripped public feature roadmap list & deduplicated missing stock queue list |
| `POST /api/feedback` · `POST /api/roadmap/:id/upvote` | **Authenticated User** *(Google / Admin)* | Login-gated feedback/message/stock-request submission & atomic upvote toggle (`401 requiresLogin` for guests) |
| `GET/PATCH/DELETE /api/admin/inbox` · `POST .../fetch-stock` | **Admin** | Triage inbox submissions, update roadmap stage/replies, & 1-click fetch queued stocks |
| `POST/GET/DELETE /mcp` | Public *(read-only)* / **`MCP_API_KEY` or Admin** *(write)* | Stateless Streamable HTTP Model Context Protocol server (`equitypeerpace-mcp`) exposing 27 tools, 5 resources/templates, and 3 prompts |
| `GET /api/mcp/info` | Public | Returns live MCP transport metadata, tool catalog, and read/write auth mode |

---

## 4. Core Analytical Algorithms

### 4.1 D3 Price Correlation Matrix (`src/utils/priceCorrelationMatrix.ts`, `PriceCorrelationMatrix.tsx`)
1. **ISO-Week Alignment (`toIsoWeekMondayKey`):** Maps every weekly close timestamp onto its UTC ISO-week Monday date (`YYYY-MM-DD`), deduplicating multiple points within the same week by keeping the latest close so Yahoo Finance, Moneycontrol, Groww, and CSV price feeds align across slight weekday offsets.
2. **Weekly Return Series:** Computes week-over-week simple returns $r_t = (P_t - P_{t-1}) / P_{t-1}$ filtered by lookback cutoff (`1Y`: 365d, `3Y`: 1095d, `5Y`: 1825d, `ALL`: unrestricted).
3. **Exact Pearson Correlation (`computePearsonCorrelation`):** For each pair $(i, j)$ sharing $n \ge 4$ overlapping return weeks (`MIN_CORRELATION_OVERLAP_WEEKS = 4`) and positive return variance ($\sigma_x^2, \sigma_y^2 \ge 10^{-15}$):
   $$r_{ij} = \text{clamp}_{[-1, 1]}\left(\frac{\sum (x_k - \bar{x})(y_k - \bar{y})}{\sqrt{\sum (x_k - \bar{x})^2 \sum (y_k - \bar{y})^2}}\right)$$
4. **D3 SVG Matrix Rendering & Transitions:**
   - Uses `d3.scaleBand` for rows/columns with `300ms` `d3.easeCubicOut` transitions triggered strictly when `orderedTickers` changes (`prevOrderKeyRef`).
   - Uses a continuous 5-stop `d3.scaleLinear` diverging palette (`[-1, -0.45, 0, 0.45, 1]`) tuned separately for Light and Dark modes, plus luminance contrast (`pickContrastTextColor`: `0.299R + 0.587G + 0.114B > 0.58 → #0F172A`, else `#FFFFFF`/`#F8FAFC`).
   - Automatically rotates top column labels `-38°` (`margin.top = 74`, `margin.right = 58`) when $N > 6$ peers so large multi-peer baskets fit with zero edge clipping.
   - Hovering applies crosshair focus (`opacity: 1` for active row/column, `0.45` elsewhere) and updates live hover pair metrics.
5. **Ordering Modes (`computeCorrelationTickerOrder`):**
   - `basket`: Original basket order.
   - `clustered`: Greedy nearest-neighbor similarity chain seeded by the highest-correlation pair (deterministic tie-break via average correlation), clustering co-moving stocks into diagonal blocks.
   - `avg_corr`: Sorted descending by average pairwise correlation across valid pairs.

### 4.2 5-Axis Focal vs. Peer Group Radar (`src/utils/focalPeerRadar.ts`, `PeerRadarChart.tsx`)
1. **Extracted Metrics:** `OPM %` (TTM), `Sales Growth (YoY %)` (4Q vs. prior 4Q / annual FY / TTM fallback), `EPS Growth (YoY %)` (4Q vs. prior 4Q / annual FY / TTM fallback), `RoCE %`, and `ROE %`.
2. **Focal vs. Peer Average Benchmarking:** Computes the arithmetic mean of all *non-focal* peers (`peerAvgRaw`) per axis alongside raw axis deltas (`focalRaw - peerAvgRaw`) and `beatsPeerAvgCount`.
3. **0–100 Peer-Relative Min-Max Scaling:** Normalizes both the focal company, the Peer Average synthetic polygon, and individual peers onto `[0, 100]` (`50` neutral fallback when $|v_{\max} - v_{\min}| < 10^{-9}$), preserving raw percentages in tooltips.

### 4.3 Basket Percentile Heatmap (`src/utils/peerMatrixHeatmap.ts`)
- Computes mid-rank basket percentiles `(worseCount + 0.5 * (equalCount - 1)) / (n - 1) * 100` (returning `null` when $n < 2$, `50` when all valid peers tie).
- **Directionality:** Higher-is-better for `Market Cap`, `TTM Sales`, `TTM OPM`, `TTM PAT`, `ROCE`, `ROE`, `Guided Sales Mid`, and `Credibility Hit Rate`; **inverted (`direction: 'lower', positiveOnly: true`)** for `P/E` (cheaper positive P/E ranks higher). `ROCE / ROE` averages available ROCE and ROE percentiles; `CMP (₹)` remains unshaded.
- Maps percentiles onto 5 accessible light/dark Tailwind tiers (`0–19th`, `20–39th`, `40–59th`, `60–79th`, `80–100th`).

### 4.4 Bulk Peer Matrix CSV Export (`src/utils/peerMatrixCsvExport.ts`)
- Exports 28 columns per peer in RFC 4180 CRLF format prefixed with UTF-8 BOM (`\uFEFF`) for clean Microsoft Excel / Google Sheets opening.
- Neutralizes spreadsheet formula injection on string cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` while keeping legitimate negative numbers numeric.

### 4.5 Guidance Evaluation, H1/H2 Mapping & Direction-Aware Drift (`src/utils/guidance.ts`)
- **Direction-Aware Verdicts:** Higher-is-better (`sales`, `opm`, `ebitda`, `net_profit`, `eps`, `capex`) vs. Lower-is-better (`borrowings`, `gross_npa`, `net_npa`, `inventory_days`).
- **H1/H2 Normalization:** Maps `H1 FYxx → Sep 20(xx-1)` and `H2 FYxx → Mar 20xx` as `frequency: 'quarterly'`, `guidanceBasis: 'estimated'`.
- **Guidance Drift Formula:**
  $$\text{Drift \%} = \text{round}_1\left(\frac{\text{Actual} - \text{Mid}}{|\text{Mid}|} \times 100\right)$$
  with zero-midpoint null guard and inverted sign for lower-is-better bias (`Conservative` vs. `Aggressive`).
- **Non-Destructive Merge (`mergeManagementGuidance`):** Preserves `manual` and `document` entries across AI refetches and external LLM imports while deduplicating chronological revisions.

### 4.6 Sector-Adaptive Charts, Screener Filters, PDF & HTML Snapshot Exports
- **24-Metric Default Stack (`src/utils/valuation.ts`):** Sector-adaptive defaults filtering bank NPA panes vs. non-bank CWIP/Inventory Days/EV-EBITDA panes, with **13Q → Next 4Q** default zoom, **How it's derived** banners, and searchable **Metric Guide Popups** (`src/utils/metricGuides.ts`, resolved safely via `getMetricGuide(key, customMetrics)`). `toMetricDefinitionFromCustom` infers `isStepSeries` directly from formula dependencies.
- **Scalable Peer Group Catalog Indexing (`src/utils/peerListCatalog.ts`):** Pure indexing, filtering, and pagination engine powering `PeerGroupDirectory` and `PeerBasketBar` Quick Switcher across 250–300+ peer groups—providing sector facet extraction with counts (`buildSectorFacets`), alphabetical buckets (`buildAlphaBuckets`, `A–Z` + `#`), cache readiness statistics (`computePeerListCacheStats`: `ready` / `partial` / `uncached`), multi-field search (list name, sector tag, notes, ticker symbols, and cached company names), deterministic sorting (`pinned_updated`, `name_asc`, `readiness`, `size_desc`, `clones_desc`), and 25-row pagination (`paginateItems`).
- **Screener Market Filtering (`src/utils/screenerMarketFilter.ts`):** Multi-column Min/Max numeric range filtering and nulls-last sorting across Screener.in industry & company tables.
- **Model Context Protocol Server (`server/mcp/createMcpServer.ts`, `auth.ts`, `stdio.ts`):** Reuses the exact shared Drizzle repository and `src/utils/*` pure analytical engines over `@modelcontextprotocol/sdk` (`StreamableHTTPServerTransport` & `StdioServerTransport`) with safe `getMetricGuide(m.key)` lookup, Zod schema validation, unlimited-size `tickers` arrays (`min(1)`), `140`-char name / `100`-char sectorTag limits, and path-traversal guards on `equitypeerpace://docs/{doc}`.
- **Read-Only HTML Snapshot (`src/utils/htmlSnapshotExport.ts`) & Vector PDFs (`src/utils/pdfChartExport.ts`, `src/utils/guidancePdfExport.ts`):** Pure `jsPDF` vector multi-page exports (`pdfChartExport.ts` A4 landscape charts; `guidancePdfExport.ts` A4 portrait company guidance, Q1→Q4 revision trails, drivers, & archived AI snapshots with `sanitizePdfText` WinAnsi safety) and zero-CDN, XSS-hardened `<script type="application/json">` HTML snapshot (`serializeJsonForScriptTag`, `sanitizeHttpUrl`).

### 4.7 Chart Enhancements, Custom Formula AST & Cross-Peer Scorecard (`src/utils/chartEnhancements.ts`)
- **Historical Valuation Bands:** Computes population median (`P50`), mean, standard deviation (`σ`), `±1σ` band lines, and current `Z-score` across visible series points on valuation panes (`hist_pe`, `val_q_pe`, `val_q_ev_ebitda`, `val_q_pb`, `val_q_mcap_sales`, `val_fwd_pe`, `val_fwd_ev_ebitda`).
- **Safe Recursive-Descent AST Parser (`CustomFormulaModal.tsx`):** Tokenizes and evaluates user arithmetic expressions (`+`, `-`, `*`, `/`, parentheses, numeric literals, metric references) without `eval` or `new Function`, validating division-by-zero safely and inferring `isStepSeries` from referenced dependencies.
- **Cross-Peer Guidance Scorecard (`buildCrossPeerGuidanceScorecard`, `GuidanceScorecardMatrix.tsx`):** Aggregates reliability tier, Hit Rate %, Beat/In-Range/Miss counts, Avg Drift %, management style, per-metric verdict cells, 4Q clickable trail summaries, and forward sales revision direction across the active basket.
- **Built-In & Saved Chart Layouts + Collapsible Sections:** Defines default institutional layouts alongside localStorage persistence (`equitypeerpace.chartLayouts.v1`, `equitypeerpace.collapsedSections.v1`) paired with sticky `SectionJumpBar.tsx`.

### 4.8 Valuation vs. Growth Scatter, Scenario Table & Inline Events (`src/utils/valuationScenarios.ts`, `src/utils/guidancePrompt.ts`)
- **Scatter Quadrant (`ValuationGrowthScatter.tsx`):** Computes 15 X/Y metrics across peers, basket medians for crosshair axes, quadrant assignments, `sqrt(Market Cap)` bubble radii, and omitted-ticker reasons.
- **Bull / Base / Bear Forward Valuation (`ScenarioValuationTable.tsx`):** Bridges guided growth (or 3Y CAGR fallback) and exit multiples into implied forward prices under **Forward P/E** (`projectedEpsMid` basis) and **Forward EV/EBITDA** (`projectedEbitdaMid` basis, excluding banks/NBFCs), computing CMP-vs-range positioning, Risk/Reward ratio, CSV export, and landscape `jsPDF` export.
- **Inline Chart Event Markers:** Aligns earnings releases and `GuidanceRevisionSnapshot` pins (`reportedDate`, `low`, `mid`, `high`, `sourceTitle`, `quote`) onto the nearest visible weekly chart slot with directional badges (`↑`, `↓`, `↔`, `→`).
- **Sector-Specific LLM Prompt Engine & Auto-Advance Queue (`guidancePrompt.ts`, `ExternalLlmPromptModal.tsx`):** Defines `SECTOR_TEMPLATE_OPTIONS` (`auto` + 10 Indian equity archetypes including `pharma_healthcare`, `fmcg_staples`, `auto_mobility`, `infra_energy`), `getSectorProfileByArchetype`, and `PromptTemplateOptions` (`horizon`, simple-math toggle, 4Q promise-vs-delivery toggle, custom focus). Single-stock imports keep the modal open, track session-imported tickers alongside DB-guided peers, and auto-advance to the next unguided peer when enabled.
- **Fundamental Screener (`src/utils/fundamentalScreener.ts`, `src/components/FundamentalScreenerView.tsx`):** Pure client-side screening pipeline over `cachedPeersByTicker` using only populated summary fields (`marketCapCr`, `latestPrice`/`currentPrice`, `dayChangePct`, `stockPE`, `rocePct`, `roePct`, `basicIndustry`), null-last numeric sorting, filter chips (`all`, `has_guidance`, `high_roce`, `low_pe`, `large_cap`, `in_notes`), **sector/industry dropdown** (`buildFundamentalIndustryOptions`), collapsible **custom numeric range filters** (`FundamentalCustomFilters`, `parseOptionalFilterNumber`, `countActiveCustomFilters`), 50-row pagination, and multi-select custom basket helpers (`toggleSelectedTicker`, `togglePageSelection`, `areAllPageRowsSelected`, `buildDefaultBasketName`) powering the **Open Study (`N`)** / **Save as Peer List** action bar on desktop and mobile.
- **v2.8 Modular Extraction:** Reduced `src/App.tsx` (`4,406` → `3,766` lines) via `useChartPaneActions.ts` (306 lines), `useGuidanceCrudHandlers.ts` (361 lines), and `AppModals.tsx` (371 lines); reduced `src/components/MultiPaneCharts.tsx` (`2,387` → `1,897` lines) via `charts/PaneVerticalScrollbar.tsx` (143 lines) and `charts/ChartTooltipContent.tsx` (372 lines).
- **v2.9 Modular Extraction:** Reduced `src/components/GuidanceSection.tsx` (`2,336` → `1,184` lines) via `src/components/guidance/` (`guidanceDisplay.ts` 178 lines, `GuidanceSnapshotsPanel.tsx` 83 lines, `GuidanceEntryForm.tsx` 616 lines, `GuidanceDriverForm.tsx` 322 lines, `GuidanceRevisionMatrixTab.tsx` 127 lines); reduced `server.ts` (`1,798` → `1,013` lines) via `server/routes/` (`guidanceRoutes.ts` 273 lines, `marketAndListsRoutes.ts` 279 lines, `feedbackRoutes.ts` 323 lines); reduced `src/App.tsx` (`3,766` → `3,497` lines) via `src/hooks/usePeerListHandlers.ts` (416 lines).
- **v3.0 Modular Extraction:** Reduced `src/components/PeerGroupDirectory.tsx` (`2,035` → `756` lines) via `src/components/peerDirectory/` (`peerDirectoryHelpers.ts` 90 lines, `PeerDirectoryEmptyStates.tsx` 92 lines, `PeerDirectoryPagination.tsx` 131 lines, `PeerDirectoryCardsView.tsx` 520 lines, `PeerDirectoryTableView.tsx` 693 lines); reduced `src/components/MultiPaneCharts.tsx` (`1,897` → `723` lines) via `src/components/charts/` (`ChartLayoutsPopover.tsx` 162 lines, `ChartLegendToolbar.tsx` 184 lines, `ChartPaneCard.tsx` 1,045 lines).

### 4.9 Research Thesis Memo & Screener Growth Engine (`src/utils/researchThesis.ts`)
- **Thesis & Conviction Tracker (`ThesisMemoPanel.tsx`):** Manages `conviction`, `stance`, Buy Zone / Exit Target `%` distances to CMP, structured notes (`Core Thesis`, `Key Catalysts`, `Key Risks`), basket CSV export, one-page A4 `jsPDF` Research Memo export (`equitypeerpace-memo-<ticker>.pdf`), and per-ticker Firestore sync (`/userResearch/{uid}/theses/{tickerId}` via `sanitizeTickerDocId`).
- **Screener YoY / QoQ Growth Calculator (`ScreenerTables.tsx`):** Computes exact-month quarterly YoY, sequential QoQ, and annual TTM-vs-prior-FY deltas, returns percentage-point (`pp`) differences for `%` rows, maps zero-base division to `NM`, and exports active table CSVs matching the displayed mode.

### 4.10 Relative Valuation Ratio Engine (`src/utils/relativeValuation.ts`, `RelativeValuationChart.tsx`)
- Reuses `computeValuationSeriesForPeer` across `val_q_pe`, `val_q_ev_ebitda`, `val_q_pb`, and `val_q_mcap_sales` with active `reportingLagDays`.
- Aligns Stock A points to nearest Stock B points within a `100-day` window, drops zero/non-positive denominators, filters by lookback (`1y` / `3y` / `5y` / `all`), and computes `current`, `median`, `mean`, `stdDev`, `±1σ` bands, `Z-score`, `% vs Median`, and CSV export.

### 4.11 Cash Conversion & Working Capital Engine (`src/utils/cashWorkingCapital.ts`, `CashConversionPanel.tsx`)
- Extracts 1st-level annual FY rows (excluding `TTM` columns) for `CFO`, `Capex` (explicit cash flow row if present, else `max(0, Δ(Fixed Assets + CWIP))`), `FCF = CFO - Capex`, `EBITDA`, `PAT`, `Sales`, `Debtor Days`, `Inventory Days`, `Days Payable`, `Cash Conversion Cycle` (computed fallback `Debtor + Inventory - Payable`), and `Working Capital Days`.
- Computes `cfoToEbitdaPct`, `cfoToPatPct`, `fcfToPatPct`, `fcfMarginPct`, `3Y Avg CFO/PAT %`, YoY `CCC` and `WC` day deltas, bank/NBFC exclusion (`isBankOrFinancePeer`), and CSV export.

---

## 5. Security & Safety Boundaries

- **Server-Side Secrets & GitHub Secret Hygiene:** `GEMINI_API_KEY`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `ADMIN_PASSCODE`, and `MCP_API_KEY` remain strictly in server `process.env`. `firebase-applet-config.json` is excluded from source control (`/.gitignore`), and the Firebase browser SDK resolves `VITE_FIREBASE_API_KEY` from environment variables / AI Studio Secrets paired with non-secret defaults (`src/lib/firebaseConfig.ts`).
- **MCP Strict Read/Write Separation (`server/mcp/auth.ts`):** Unauthenticated HTTP `/mcp` callers are restricted to the 16 read-only cached analytics tools and public resources; privileged write/scrape/AI tools verify `MCP_API_KEY` via constant-time `crypto.timingSafeEqual` or verified Admin credentials (`MCP_READ_ONLY=true` globally disables writes when enabled).
- **Token-Derived User Identity & Login-Gated Mutations:** `POST /api/feedback` and `POST /api/roadmap/:id/upvote` verify Bearer tokens via `verifyAuthenticatedUser` (`401 requiresLogin: true` for guests) and derive `authorUid`/`voterKey` strictly from the verified server identity rather than untrusted request headers.
- **PII Stripping on Public Feedback Endpoints (`src/utils/feedback.ts`):** `stripFeedbackItemForPublicRoadmap` and `stripFeedbackItemForStockQueue` strip `contactEmail`, `authorUid`, and raw `diagnostics` before serving `/api/roadmap` or `/api/stock-requests`.
- **Firestore RBAC (`firestore.rules` & `security_spec.md`):** Enforces default-deny global catch-all, strict field whitelists (`hasOnly`), server timestamp verification (`request.time`), PII isolation on `/users`, owner isolation on `/userSettings`, `/userResearch`, and `/userResearch/{uid}/theses` (`list: false` on `/userResearch`, zero `get()` reads on `/theses`, native Maps/Lists with zero JSON blobs, bounded sizes), public/private boundaries on `/peerLists` (allowing 1+ tickers, `name <= 140`, `sectorTag <= 100`), and admin escalation prevention.
- **No Raw HTML Injection:** Documentation Modal (pure React AST) and offline HTML Snapshot viewer (`createElement` / `createElementNS` / `textContent`) never use `dangerouslySetInnerHTML`.
