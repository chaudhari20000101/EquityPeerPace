# EquityPeerPace — Design Specification (DS)

**Document ID:** EPP-DS-001  
**Version:** 5.5  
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
│  App.tsx (164) + AppWorkspaceMain (189) + WorkspaceTopChrome (181) +       │
│    hooks/ (useAppController 294 · useStudyUrlSync 124 · useStudyListOpener │
│    179 · useGuidanceSnapshotActions 117 · useChartLayoutActions 151 ·      │
│    useWorkspaceImportExport + dynamic htmlSnapshotExport)                  │
│             + AuthContext (firebaseConfig.ts env + public defaults)          │
│             + AdminAccessModal (admin/* · Inbox/Session) + adminAuth 284   │
│               → server/admin/adminSessionTokens 87                         │
│             + CommunityFeedbackModal (273 → feedback/* · Submit/Map/Queue)   │
│             + ThemeContext + DocumentationModal (/docs/*.md via React AST) │
│                                                                            │
│  GlobalNotesHub (notesHub/* · Tags · Quick Edit · Bulk · KPI · CSV · PDF)  │
│  GuidanceScreenerHub (272 → screener/* · Lazy FundamentalScreenerView +    │
│    Presets & Zero-Match Tips)                                              │
│  PeerStudyLauncher (launcher/LauncherHeroCard + gallery/templates)         │
│  ├── PeerGroupDirectory (250+ lists · Table/Cards · Sector Rail · A–Z)     │
│  └── PeerBasketBar (234 → peerBasket/* · BasketWorkspaceActions · CopyLink)│
│                         ├── Shared Server Hydration (/api/workspace/bootstrap)
│                         ├── Firebase Auth + Firestore (6 Collections:        │
│                         │   /users, /userSettings, /peerLists, /admins,      │
│                         │   /userResearch/{uid}, .../theses/{tickerId})      │
│                         ├── IndexedDB v2 (equitypeerpace-local-db)         │
│                         ├── localStorage (guidance + 11 v1 mirror/pref keys) │
│                         ├── Portable Workspace .json (schemaVersion: 2)    │
│                         ├── Read-Only HTML Snapshot (htmlSnapshot/* · 8 Tabs, Dark/Print) │
│                         └── Vector PDF Reports (Charts/Guidance/Scen/Radar)  │
│                                                                            │
│  Analytical Views (Pure Derived Logic in src/utils/*.ts)                   │
│   ├── utils/valuation.ts (45) → valuation/ (metricSpecs · tableHelpers ·   │
│   │   timelineAndZoom · valuationSeries)                                   │
│   ├── utils/peerRadarMatrix.ts (4) → peerRadar/ (types · marginTrend ·     │
│   │   scoring · axes · exports · radarMatrixStorage) + radarMatrixPdfExport│
│   ├── utils/guidance.ts (64) → guidance/ (guidanceMeta · guidanceScoring · │
│   │   guidanceProjection · guidanceChartOverlays · guidanceStorage)        │
│   ├── utils/htmlSnapshotExport.ts → htmlSnapshot/* (incl. radarMatrix)     │
│   ├── utils/guidancePrompt.ts (28) → guidancePrompt/ (5 modules)           │
│   ├── MultiPaneCharts (Bands · Custom Formulas · Layouts · Events · PDF)   │
│   │   └── charts/ (PaneVerticalScrollbar · ChartTooltipContent ·           │
│   │       ChartLayoutsPopover · ChartLegendToolbar · ChartPaneCard)        │
│   ├── hooks/ (usePeerDataLoader · useGuidanceFetchActions ·                │
│   │   useWorkspacePersistence · useChartPaneActions ·                      │
│   │   useGuidanceCrudHandlers · usePeerListHandlers · useThesisNotesSync)  │
│   ├── AppModals (8 lazy modals) · FundamentalScreenerView                  │
│   ├── PeerComparisonMatrix (8 Tabs: Metrics|RadarMatrix|Scatter|Scen|Rel|) │
│   │    ├── Metrics Table + Heatmap + Conviction Badges + 28-Col CSV Export │
│   │    ├── PeerRadarChart (5-Axis Recharts: Focal vs. Peer Avg / All Peers)│
│   │    ├── PeerRadarMatrixView (4 Pillars/7 Sub · Weights · Grid/Overlay · PDF)
│   │    ├── ValuationGrowthScatter (15 Metrics · 5 Presets · Medians · CSV) │
│   │    ├── ScenarioValuationTable (Bull/Base/Bear · Sync · P/E & EV · PDF) │
│   │    ├── RelativeValuationChart (A÷B Ratio · ±1σ Bands · Swap · CSV)     │
│   │    ├── CashConversionPanel (CFO/FCF/CCC Table + Bar + Trend + CSV)     │
│   │    ├── ThesisMemoPanel (Lazy · Quick-Fill Targets · Filters · PDF)     │
│   │    └── PriceCorrelationMatrix (D3 v7 + d3-transition · Clustering)     │
│   ├── GuidanceSection (165 → guidance/GuidanceWorkbenchBody 240 + tabs)    │
│   ├── ScreenerMarketExplorerModal (396 → screenerMarket/* · Range Filters) │
│   └── ScreenerTables (405 → screener/* · Abs/YoY/QoQ · Std/Compact · CSV)  │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ REST JSON + Admin Bearer / Streamable HTTP MCP
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                  Express Server + Drizzle ORM (Port 3000)                  │
│  • Shared DB (server/db/): Local SQLite (./data/equitypeerpace.db)         │
│    or Turso Cloud (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN)                  │
│    repository.ts (412) → repo/ (feedback · guidance · mappers · stock/mkt) │
│  • Admin & MCP Auth (server/adminAuth.ts, server/mcp/auth.ts):             │
│    Firebase Google JWKS · Scrypt Token · Timing-Safe MCP_API_KEY           │
│  • MCP Server (server/mcp/): /mcp Streamable HTTP · /api/mcp/info · stdio  │
│    createMcpServer.ts (35) + registerReadTools (9) + registerWriteTools (9)│
│    + focused registrar/shared modules (27 Tools · 5 Resources · 3 Prompts) │
│  • Upstream Engines: Screener Parser (252 → tableParser 344) ·             │
│    Yahoo→Moneycontrol→Groww · Gemini                                       │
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
| `/userResearch/{userId}` | Strictly Owner-only (`list: false`; native Maps & Lists, zero `JSON.stringify` blobs) | `{ ownerId, customMetrics (≤30), savedLayouts (≤30), collapsedSections (≤8 keys), showChartEvents, promptPrefs, scenarioOverrides (≤200 keys), radarWeights (4 pillar floats 0..100), updatedAt }` |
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
  - `equitypeerpace.statementDensity.v1` — Financial statement row density preference (`comfortable` / `Std` vs. `compact` / `Compact`, `ScreenerTables.tsx`).
  - `equitypeerpace.radarWeights.v1` — Multi-Axis Peer Radar Matrix pillar weights (`valuation`, `capital_return`, `margin_trend`, `guidance`, normalized & persisted via `radarMatrixStorage.ts`).
  - `equitypeerpace.recentStudies.v1` — Local-only history of up to 8 recently opened studies (`recentStudies.ts`, `useRecentStudies.ts`, `RecentStudiesStrip.tsx`).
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
- **v3.2 Modular Extraction:**
  - Reduced `src/App.tsx` (`3,498` → `1,511` lines) via `src/hooks/` (`usePeerDataLoader.ts` 1,262, `useGuidanceFetchActions.ts` 306, `useWorkspacePersistence.ts` 1,031).
  - Converted `src/utils/htmlSnapshotExport.ts` (`22`-line barrel) → `src/utils/htmlSnapshot/` (`snapshotBody.ts` 106, `snapshotClientCharts.ts` 912, `snapshotClientSections.ts` 851, `snapshotHtml.ts` 43, `snapshotPayload.ts` 318, `snapshotStyles.ts` 552, `snapshotTypes.ts` 199).
  - Converted `src/utils/guidancePrompt.ts` (`28`-line barrel) → `src/utils/guidancePrompt/` (`promptBuilder.ts` 339, `promptCoercers.ts` 271, `promptParser.ts` 824, `promptTypes.ts` 114, `sectorProfiles.ts` 328).
  - Reduced `server/mcp/createMcpServer.ts` (`35`-line assembler) → `server/mcp/` (`mcpShared.ts` 216, `registerMarketAndWorkspaceTools.ts` 403, `registerReadTools.ts` 891, `registerResourcesAndPrompts.ts` 311, `registerWriteTools.ts` 560).
  - Reduced `server/db/repository.ts` (`412`-line delegating `WorkspaceRepository`) → `server/db/repo/` (`feedbackRepo.ts` 408, `guidanceRepo.ts` 220, `rowMappers.ts` 133, `stockAndMarketRepo.ts` 415).
  - Reduced `src/components/ScreenerMarketExplorerModal.tsx` (`1,481` → `663` lines) → `src/components/screenerMarket/` (`MarketCompaniesTable.tsx` 660, `MarketIndustrySidebar.tsx` 179, `MarketSelectionTray.tsx` 117, `marketExplorerUtils.ts` 53).
  - Reduced `src/components/PeerBasketBar.tsx` (`1,322` → `323` lines) → `src/components/peerBasket/` (`ActiveBasketChips.tsx` 421, `BasketAnalyticalControls.tsx` 251, `BasketStatusBanners.tsx` 239, `StudyQuickSwitcher.tsx` 331).
- **v3.3 Modular Extraction & Accessibility/Performance Polish:**
  - Reduced `src/components/CommunityFeedbackModal.tsx` (`1,287` → `642` lines) → `src/components/feedback/` (`feedbackModalUtils.ts` 41, `FeedbackSubmitTab.tsx` 428, `FeedbackRoadmapTab.tsx` 222, `FeedbackStockQueueTab.tsx` 216).
  - Reduced `src/components/AdminAccessModal.tsx` (`1,052` → `530` lines) → `src/components/admin/` (`adminModalUtils.ts` 28, `AdminInboxTab.tsx` 382, `AdminSessionTab.tsx` 276).
  - Reduced `src/utils/guidancePdfExport.ts` (`1,210` → `195` lines) → `src/utils/guidancePdf/` (`pdfFormatHelpers.ts` 154, `pdfExecutiveSections.ts` 400, `pdfAuditSections.ts` 611).
  - Reduced `src/components/ExternalLlmPromptModal.tsx` (`1,055` → `510` lines) → `src/components/llmPrompt/` (`llmPromptPrefs.ts` 70, `LlmPromptLeftPanel.tsx` 356, `LlmPromptRightPanel.tsx` 285).
  - Reduced `src/components/GlobalNotesHub.tsx` (`1,015` → `269` lines) → `src/components/notesHub/` (`notesHubHelpers.ts` 32, `NotesHubHeader.tsx` 222, `NotesHubKpiAndControls.tsx` 153, `NotesHubRowsList.tsx` 293, `NotesHubEditorPanel.tsx` 275).
  - Reduced `src/components/GuidanceSection.tsx` (`1,184` → `630` lines) → added `src/components/guidance/` (`GuidanceHeaderBar.tsx` 342, `GuidanceRangesTableTab.tsx` 299, `GuidanceDriversTab.tsx` 122).
  - Reduced `src/hooks/usePeerDataLoader.ts` (`1,262` → `434` lines) → `src/hooks/peerData/` (`peerLoaderHelpers.ts` 145, `usePeerHydration.ts` 107, `usePeerBatchActions.ts` 440, `useGranularPeerRefetch.ts` 325).
  - Reduced `src/hooks/useWorkspacePersistence.ts` (`1,031` → `604` lines) → `src/hooks/workspacePersistence/` (`persistenceHelpers.ts` 122, `useWorkspaceCloudSync.ts` 282, `useWorkspaceBootstrap.ts` 275).
  - Applied `React.memo`, `useMemo`/`useCallback` stability, `role="dialog"` + `aria-modal="true"` + backdrop/`Escape` close, `role="group"` + `aria-pressed` toggles, `aria-expanded` triggers, keyboard Enter/Space row selection, and `aria-live="polite"` status announcements across refactored modals, `GlobalNotesHub`, `GuidanceSection`, and `PeerComparisonMatrix`.
- **v3.4 Modular Extraction, Keyboard Shortcuts Help Modal & Table Accessibility Polish:**
  - Trimmed `src/App.tsx` (`1,467` lines) by extracting `src/components/workspace/` (`ActiveStudyWorkspace.tsx` 240, `WorkspaceFooter.tsx` 74 including `StudyLoadingSkeleton` with `role="status"` + `aria-live="polite"` + `aria-busy="true"`), wiring `TopBar.tsx` (348) and lazy-loaded `KeyboardShortcutsModal.tsx` (123) inside `AppModals.tsx` (387).
  - Added pure keyboard shortcut engine `src/utils/keyboardShortcuts.ts` (90) + `keyboardShortcuts.test.ts` (86, 4 tests) supporting global `?` help toggle, `1`–`4` study section jumps, and input/contentEditable/modifier suppression.
  - Split `src/components/charts/ChartPaneCard.tsx` (556) → `ChartPaneHeader.tsx` (316) and `ChartPaneLines.tsx` (346, pure Recharts direct-child render functions with keyboard-accessible guidance markers).
  - Split `src/components/PeerComparisonMatrix.tsx` (434) → `src/components/peerMatrix/` (`PeerMatrixTabs.tsx` 85 with WAI-ARIA roving `tabIndex` + `ArrowLeft`/`ArrowRight`/`Home`/`End`, `PeerMatrixMetricsTable.tsx` 481 with `sr-only` caption and `scope="col"`).
  - Split `src/components/ThesisMemoPanel.tsx` (202) → `src/components/thesisMemo/` (`ThesisTrackerList.tsx` 401 with `sr-only` caption, `scope="col"`, and Enter/Space row selection, `ThesisMemoEditor.tsx` 339).
  - Split `src/components/FundamentalScreenerView.tsx` (376) → `src/components/fundamentalScreener/` (`FundamentalScreenerToolbar.tsx` 322, `FundamentalScreenerResults.tsx` 415 with `sr-only` caption, `scope="col"`, and sortable `aria-sort` headers).
  - Split `src/components/SharedCachedStocksTable.tsx` (491) → `src/components/cachedStocks/` (`CachedStocksHeaderRow.tsx` 391 with `scope="col"` & `aria-sort`, `CachedStocksPagination.tsx` 162).
  - Split `src/utils/valuation/valuationSeries.ts` (518) → `valuationMultiples.ts` (437) and `peerRadarSeries.ts` (160); split `src/utils/valuation/metricSpecs.ts` (587) → `metricSpecCatalog.ts` (424) while keeping the `valuation.ts` barrel unchanged.
- **v3.5 Modular Extraction, Domain Types & Quick-Open Recent Studies Strip:**
  - Trimmed `src/App.tsx` (`1,455` lines) by extracting `src/hooks/useAppUiState.ts` (116) and `src/hooks/useRecentStudies.ts` (46), backed by pure utility `src/utils/recentStudies.ts` (145) + `recentStudies.test.ts` (92, 4 tests) persisting up to 8 deduplicated studies in `localStorage` (`equitypeerpace.recentStudies.v1`).
  - Split `src/types/financial.ts` (5-line barrel) → `marketData.ts` (134), `guidance.ts` (390), `charts.ts` (222), and `workspace.ts` (222).
  - Split `src/utils/valuationScenarios.ts` (4-line barrel) → `valuationScenarios/` (`scatterQuadrant.ts` 403, `scenarioModels.ts` 341, `chartEventMarkers.ts` 204); split `src/utils/guidance/guidanceScoring.ts` (3-line barrel) → `guidanceEvaluation.ts` (447) and `guidanceAnalytics.ts` (437).
  - Split `src/utils/pdfChartExport.ts` (255) → `pdfChart/` (`pdfChartHelpers.ts` 191, `pdfChartPaneRenderer.ts` 440); split `src/utils/htmlSnapshot/snapshotClientCharts.ts` (439) → `snapshotClientCore.ts` (236) and `snapshotClientControls.ts` (218); split `src/utils/guidancePrompt/promptParser.ts` (283) → `promptJsonExtract.ts` (285) and `promptEntryNormalizer.ts` (378).
  - Split `server/mcp/registerReadTools.ts` (9-line assembler) → `readToolsStocks.ts` (404) and `readToolsAnalytics.ts` (508); split `server/yahooFinance.ts` (236) → `yahoo/` (`priceNormalize.ts` 360, `fallbackFeeds.ts` 239).
  - Split `src/components/MetricSelectorDropdown.tsx` (515) → `charts/` (`metricSelectorPosition.ts` 121, `MetricGuideCard.tsx` 44, `MetricSelectorMenu.tsx` 269); split `src/components/GuidanceTrailDrawer.tsx` (402) → `guidance/` (`guidanceTrailHelpers.ts` 91, `GuidanceRevisionForm.tsx` 407).
  - Split `src/components/PeerStudyLauncher.tsx` (553) → `launcher/` (`RecentStudiesStrip.tsx` 126, `PeerListEditorForm.tsx` 199, `StarterTemplatesSection.tsx` 211); split `src/components/ScreenerTables.tsx` (405) → `screener/` (`ScreenerDataTableCard.tsx` 361).
- **v3.6 Modular Extraction, EPS CAGR (3Y/5Y) Pane & Keyboard Accessibility Polish:**
  - Added **3Y vs. 5Y EPS CAGR Comparison Pane**: pure utility `src/utils/epsCagrComparison.ts` (282) + `epsCagrComparison.test.ts` (4 tests) and `src/components/charts/EpsCagrComparisonPane.tsx` (449, grouped Recharts `BarChart` at `#chart-pane-eps-cagr`, minimize toggle, sort modes `basket` / `cagr3y_desc` / `cagr5y_desc` / `accel_desc`, median lines & badges, click-to-focus, keyboard-accessible summary table, omitted notes, CSV export, and `focus-visible` outlines), mounted in `MultiPaneCharts.tsx` with `PaneJumpStrip.tsx` jump pill (`jump-eps-cagr-btn`).
  - Trimmed `server.ts` (`1,013` → `310` lines) via `server/httpHelpers.ts` (39), `server/routes/peerAndStockRoutes.ts` (618), and `server/routes/mcpHttpRoutes.ts` (106); split `server/guidanceService.ts` (`666` → `429` lines) via `server/guidance/guidanceCoercers.ts` (218, `guidanceCoercers.test.ts` 4 tests) and `server/guidance/guidancePromptBuilder.ts` (53).
  - Split `src/utils/htmlSnapshot/snapshotClientSections.ts` (`851` → `5` lines) → `snapshotClientMatrix.ts` (203), `snapshotClientGuidance.ts` (414), and `snapshotClientFinancials.ts` (236).
  - Split `src/utils/localWorkspaceDb.ts` (`798` → `429` lines) → `src/utils/localWorkspace/idbCore.ts` (244) and `src/utils/localWorkspace/workspaceSnapshotIo.ts` (180, `workspaceSnapshotIo.test.ts` 3 tests).
  - Split `src/utils/guidance/guidanceChartOverlays.ts` (`723` → `231` lines) → `guidanceOverlayAnchors.ts` (390, `guidanceOverlayAnchors.test.ts` 2 tests); split `src/utils/metricGuides.ts` (`624` → `130` lines) → `src/utils/metricGuides/coreMetricGuides.ts` (225) and `extendedMetricGuides.ts` (279).
  - Split `src/context/AuthContext.tsx` (`761` → `235` lines) → `src/context/auth/` (`authTypes.ts` 88, `useAuthSubscriptions.ts` 323, `authMutations.ts` 249); split `src/components/DocumentationModal.tsx` (`736` → `273` lines) → `src/components/docs/` (`markdownParser.ts` 263, `MarkdownRenderer.tsx` 217, `DocsSidebarOutline.tsx` 44) with `aria-live="polite"` search hit count and `focus-visible` outlines.
  - Split `src/components/MultiPaneCharts.tsx` (`761` → `602` lines) → `src/components/charts/` (`MultiPaneHeader.tsx` 164, `PaneJumpStrip.tsx` 63) and `src/hooks/useChartVerticalZoom.ts` (79); split `src/components/PeerGroupDirectory.tsx` (`756` → `487` lines) → `src/components/peerDirectory/` (`DirectoryFilterToolbar.tsx` 296, `DirectorySectorSidebar.tsx` 110) with `aria-live="polite"` result summary and `focus-visible` outlines.
  - Trimmed `src/App.tsx` (`1,455` → `1,382` lines) via `src/hooks/useAppKeyboardShortcuts.ts` (43) and `src/hooks/useWorkspaceAdminSession.ts` (107).
- **v3.7 Modular Extraction, Revenue & PAT CAGR (3Y/5Y) Pane & Mobile/Chart Accessibility Polish:**
  - Added **3Y vs. 5Y Revenue & PAT CAGR Comparison Pane**: pure utility `src/utils/fundamentalCagrComparison.ts` (316) + `fundamentalCagrComparison.test.ts` (4 tests) and `src/components/charts/FundamentalCagrComparisonPane.tsx` (558, grouped Recharts `BarChart` at `#chart-pane-rev-pat-cagr`, `Revenue | PAT` switcher, bank `Interest Earned` support, TTM skip, non-positive base handling, minimize toggle, sort modes, median lines & badges, click-to-focus, keyboard-accessible summary table, and formula-safe CSV export), mounted in `MultiPaneCharts.tsx` with `PaneJumpStrip.tsx` jump pill (`jump-rev-pat-cagr-btn`).
  - Trimmed `src/App.tsx` (`1,382` → `1,133` lines) via `src/hooks/useAppBasketActions.ts` (396, extracting basket add/remove/clear, study open, missing-ticker fetch, local/admin peer list upsert, and Notes Hub ticker open handlers).
  - Split `src/components/peerDirectory/PeerDirectoryTableView.tsx` (`693` → `423` lines) → `PeerDirectoryRowActions.tsx` (358); split `src/components/screenerMarket/MarketCompaniesTable.tsx` (`660` → `500` lines) → `MarketFilterToolbar.tsx` (236).
  - Split `src/components/PriceCorrelationMatrix.tsx` (`645` → `523` lines) → `src/components/correlation/` (`CorrelationInsightsPanel.tsx` 118, `CorrelationLegendBar.tsx` 41); split `src/components/GuidanceScorecardMatrix.tsx` (`608` → `428` lines) → `src/components/guidance/` (`scorecardStyles.ts` 109, `ScorecardFilterBar.tsx` 135).
  - Split `src/components/ScreenerMarketExplorerModal.tsx` (`663` → `396` lines) → `src/hooks/useScreenerMarketData.ts` (237) and `src/components/screenerMarket/MarketExplorerHeader.tsx` (148); split `src/components/guidance/GuidanceEntryForm.tsx` (`616` → `492` lines) → `GuidanceAttributionFields.tsx` (198, with `focus-visible` outlines and mobile touch heights).
  - Split `server/routes/peerAndStockRoutes.ts` (`618` → `347` lines) → `server/routes/stockImportRoutes.ts` (289, extracting `/api/db/import-local`, `/api/peers/import-html`, and `/api/peer/import-price-csv`); split `src/utils/guidancePdf/pdfAuditSections.ts` (`611` → `326` lines) → `pdfArchiveAndFooterSections.ts` (303, re-exported for backward compatibility).
  - Split `src/components/CommunityFeedbackModal.tsx` (`642` → `273` lines) → `src/hooks/useCommunityFeedbackData.ts` (402) and `src/components/feedback/FeedbackModalHeader.tsx` (127); split `src/components/GuidanceSection.tsx` (`630` → `397` lines) → `src/hooks/useGuidanceSectionState.ts` (292) and `src/components/guidance/GuidanceCommentaryFooter.tsx` (45).
  - Added `src/utils/splitHelpersV37.test.ts` (4 tests covering extracted `scorecardStyles.ts` and `guidancePdf/pdfFormatHelpers.ts`) plus `focus-visible` outlines and mobile touch-target polish across extracted modals, tabs, and guidance forms.
- **v3.8 Modular Extraction, Valuation Percentile Strip, Lazy Loading & Test Coverage:**
  - Added **Valuation Percentile Strip** (`src/components/peerMatrix/ValuationPercentileStrip.tsx`, 191 lines) mounted in `PeerComparisonMatrix.tsx` directly above `PeerMatrixTabs`, rendering the focal ticker vs. peer count and up to 6 clickable percentile chips (`P/E`, `EV/EBITDA`, `Fwd P/E`, `Fwd EV/EB`, `OPM`, `ROCE`) with tier labels, tooltips, `focus-visible` outlines, and 1-click tab jumps.
  - Trimmed `src/App.tsx` (`1,133` → `885` lines) via `src/hooks/useAppWorkspaceDerived.ts` (184), `src/components/workspace/WorkspaceMainViews.tsx` (243), `src/hooks/useAppNavigation.ts` (169), and `src/components/workspace/WorkspaceBottomChrome.tsx` (65), plus inline deduplication of repeated modal callbacks.
  - Split `src/components/MultiPaneCharts.tsx` (`611` → `483` lines) via `src/hooks/useMultiPaneData.ts` (258) and lazy-loaded `CustomFormulaModal`, `EpsCagrComparisonPane`, and `FundamentalCagrComparisonPane` via `React.lazy` + `<Suspense>`.
  - Split `src/lib/firebasePayloads.ts` (`627` → `342` lines) via `src/lib/firebaseResearchPayloads.ts` (296, re-exported for backward compatibility); split `src/hooks/useWorkspacePersistence.ts` (`604` → `267` lines) via `src/hooks/workspacePersistence/useWorkspaceImportExport.ts` (474).
  - Split `src/components/ScenarioValuationTable.tsx` (`597` → `350` lines) via `src/utils/scenarioPdfExport.ts` (100) and `src/components/scenarios/ScenarioTableRow.tsx` (200, with `h-7 sm:h-6` mobile inputs, `aria-label` reset, and `focus-visible` rings); split `src/components/ValuationGrowthScatter.tsx` (`564` → `454` lines) via `src/components/scatter/ScatterTooltipCard.tsx` (88) and `ScatterQuadrantSidebar.tsx` (97, `aria-pressed` & `focus-visible:ring-inset`).
  - Split `src/components/GuidanceScreenerHub.tsx` (`590` → `397` lines, lazy-loading `FundamentalScreenerView` via `React.lazy` + `<Suspense>` with `role="status"`/`aria-live="polite"`) via `src/components/screener/GuidanceScreenerResults.tsx` (241, mobile cards & desktop `sr-only` caption table); split `src/utils/peerListCatalog.ts` (`598` → `367` lines) via `src/utils/peerListCatalogSearch.ts` (256, re-exported for compatibility).
  - Split `server/screenerParser.ts` (`577` → `252` lines) via `server/screener/screenerTableParser.ts` (344, re-exported cleanly); split `server/mcp/registerWriteTools.ts` (`560` → `9`-line assembler) via `server/mcp/writeToolsStocks.ts` (338) and `server/mcp/writeToolsCommunity.ts` (234).
  - Added 3 unit test suites (16 new tests): `src/utils/formatters.test.ts`, `src/utils/appWorkspaceHelpers.test.ts`, and `src/lib/firebasePayloads.test.ts` (bringing the suite to **46 files / 212 passing tests**).
- **v3.9 Modular Cleanup, Vendor Bundle Splitting & Unit Test Expansion:**
  - Trimmed `src/App.tsx` (`885` → `719` lines) via `src/hooks/useAppWorkspaceState.ts` (173), `src/components/workspace/WorkspaceTopChrome.tsx` (181), and grouped `auth`/`ws`/`ui` hook objects.
  - Split `src/utils/valuation/metricSpecs.ts` (`587` → `213` lines) via `src/utils/valuation/coreMetricSpecs.ts` (377); split `src/utils/chartEnhancements.ts` (`563` → `229` lines) via `src/utils/chartFormulaParser.ts` (346, re-exported for backward compatibility); split `src/utils/guidance/guidanceProjection.ts` (`560` → `410` lines) via `src/utils/guidance/guidanceProjectionHelpers.ts` (193).
  - Split `src/components/charts/FundamentalCagrComparisonPane.tsx` (`558` → `396` lines) via `FundamentalCagrDetails.tsx` (204, `sr-only` caption, `scope="col"`, `aria-pressed`, `focus-visible` ring, `py-2 sm:py-1.5` mobile touch height); split `src/components/charts/ChartPaneCard.tsx` (`556` → `440` lines) via `ChartPaneSubParts.tsx` (195).
  - Split `src/components/PeerStudyLauncher.tsx` (`553` → `331` lines) via `src/hooks/usePeerListEditor.ts` (172) and `src/components/launcher/LauncherGalleryBanners.tsx` (139); split `src/components/RelativeValuationChart.tsx` (`540` → `310` lines) via `src/components/relativeValuation/RelativeValuationParts.tsx` (351, `aria-pressed`, `focus-visible` rings, `h-8 sm:h-7` mobile touch targets).
  - Split `src/components/AdminAccessModal.tsx` (`530` → `315` lines, arrow-key tab navigation & `focus-visible` rings) via `src/hooks/useAdminInbox.ts` (277); split `src/components/GuidanceReliabilityHeatmap.tsx` (`528` → `266` lines, re-exporting `PeerGuidanceSummaryCard`) via `src/components/guidance/guidanceHeatmapStyles.ts` (165) and `PeerGuidanceSummaryCard.tsx` (105).
  - Added `build.rollupOptions.output.manualChunks` in `vite.config.ts` isolating `vendor-lucide`, `vendor-d3`, `vendor-jspdf`, `vendor-recharts`, and `vendor-firebase` while retaining existing `React.lazy` tab splitting across `PeerComparisonMatrix`, `MultiPaneCharts`, and `GuidanceScreenerHub`.
  - Added 6 unit test suites (19 new tests): `server/httpHelpers.test.ts`, `src/utils/scenarioPdfExport.test.ts`, `src/utils/researchThesisPdf.test.ts`, `src/utils/peerListCatalogSearch.test.ts`, `src/utils/chartFormulaParser.test.ts`, and `src/utils/guidanceProjectionHelpers.test.ts` (bringing the suite to **52 files / 231 passing tests**).
- **v4.0 Shareholding Pattern Trend Pane, Lazy Loading & Final 500+ Line Splits:**
  - Added **Shareholding Pattern Promoter & FII/DII Trend Pane**: pure extractor `src/utils/shareholdingTrend.ts` (280, computing `institutional = FII + DII` totals, 1Q/4Q `pp` deltas, aligned peer series, and formula-safe CSV export), `src/components/charts/ShareholdingTrendDetails.tsx` (224, tooltips + accessible summary table with `sr-only` caption & `scope="col"`), and lazy-loaded `src/components/charts/ShareholdingTrendPane.tsx` (312, `#chart-pane-shareholding`, `Peer Trend | Composition`, category toggles, minimize/expand, CSV export) wired into `MultiPaneCharts.tsx` and `PaneJumpStrip.tsx` (`jump-shareholding-btn`).
  - Trimmed `src/App.tsx` (`719` → `320` lines) via `src/hooks/useAppController.ts` (374) and split `src/utils/htmlSnapshot/snapshotStyles.ts` (`4` lines) via `snapshotBaseStyles.ts` (292) & `snapshotSectionStyles.ts` (261).
  - Split `src/utils/priceCorrelationMatrix.ts` (`384` lines) via `src/utils/correlationCellStyles.ts` (154) and `src/components/PriceCorrelationMatrix.tsx` (`214` lines) via `src/components/correlation/useCorrelationMatrixD3.ts` (335, `h-8 sm:h-7` mobile touch targets & `focus-visible` rings).
  - Split `src/components/peerDirectory/PeerDirectoryCardsView.tsx` (`368` lines) via `PeerDirectoryCardActions.tsx` (212) and `src/components/CashConversionPanel.tsx` (`354` lines, `sr-only` caption, `aria-sort`, `h-8 sm:h-7` CSV button) via `src/components/cashConversion/CashConversionCharts.tsx` (197).
  - Split `src/components/ImportScreenerHtmlModal.tsx` (`277` lines) via `src/hooks/useScreenerHtmlImport.ts` (292) and `src/components/ExternalLlmPromptModal.tsx` (`168` lines) via `src/hooks/useExternalLlmPrompt.ts` (385).
  - Split `src/utils/guidance/guidanceStorage.ts` (`247` lines) via `src/utils/guidance/guidanceMerge.ts` (280), `src/utils/valuation/valuationSeries.ts` (`378` lines) via `src/utils/valuation/availableMetrics.ts` (157), and `server/mcp/readToolsAnalytics.ts` (`390` lines) via `server/mcp/readToolsAnalyticsGuidance.ts` (137).
  - Added route- and section-level `React.lazy` + `<Suspense>` (`role="status"` / `aria-live="polite"`) splitting for `PeerStudyLauncher` (in `WorkspaceMainViews.tsx`), `ActiveStudyWorkspace` (in `App.tsx`), and `MultiPaneCharts` / `PeerComparisonMatrix` / `GuidanceSection` / `ScreenerTables` (in `ActiveStudyWorkspace.tsx`), shrinking the main `index-*.js` entry bundle from **`1,335.26 kB` (`324.71 kB` gzip)** down to **`785.13 kB` (`216.42 kB` gzip)** (`-41.2%` raw / `-33.4%` gzip).
  - Added 4 unit test suites (17 new tests): `src/utils/shareholdingTrend.test.ts` (5), `src/utils/correlationCellStyles.test.ts` (3), `server/mcp/mcpShared.test.ts` (7), and `server/guidancePromptBuilder.test.ts` (2), bringing the suite to **56 files / 248 passing tests**.
- **v4.4 Modular Splits, Firebase Chunk Split, Chart Render Optimization & A11y Polish:**
  - Split 11 remaining 410–424 line modules into focused companions (every target trimmed to 232–353 lines): `ScreenerTables.tsx` (`232`) + `screener/ScreenerControlsBar.tsx`, `GuidanceSection.tsx` (`315`) + `guidance/GuidanceWorkbenchChrome.tsx`, `usePeerListHandlers.ts` (`319`) + `peerListHandlersHelpers.ts`, `FundamentalScreenerResults.tsx` (`305`) + `FundamentalScreenerMobileCards.tsx`, `stockAndMarketRepo.ts` (`341`) + `marketCacheRepo.ts`, `snapshotClientGuidance.ts` (`299`) + `snapshotClientGuidanceDrift.ts`, `GuidanceDriftChart.tsx` (`317`) + `guidance/GuidanceDriftTooltip.tsx`, `repository.ts` (`252`) + `workspaceMetaRepo.ts`, `screenerMarket.ts` (`270`) + `screener/screenerMarketDirectory.ts`, `guidanceProjection.ts` (`342`) + `guidance/guidanceProjectionMath.ts`, and `TimelineZoomBar.tsx` (`353`) + `charts/TimelineZoomControls.tsx`.
  - Split `firebase/firestore` (`@firebase/firestore`) into `vendor-firebase-firestore` (`415.79 kB` / `121.66 kB` gzip) and remaining Firebase modules into `vendor-firebase-core` (`148.91 kB` / `48.35 kB` gzip) inside `vite.config.ts`, eliminating Vite's last >500 kB chunk warning.
  - Optimized chart rendering in `ChartPanePlotSurface.tsx` and `ChartPaneLines.tsx` by memoizing `tickersWithActualDots` and `tickersWithGuidMarkers` Sets from visible window `data` and passing `dot={false}` for series with zero dots/markers in the active window.
  - Added `Home`/`End` keyboard jump support to `TimelineZoomBar` zoom sliders and audited mobile touch targets (`h-9 sm:h-8`, `h-8 sm:h-7`, `p-1.5 sm:p-1`), `role="region"` ARIA labels, and `focus-visible` rings across `ScreenerTables`, `GuidanceSection`, `FundamentalScreenerResults`, `GuidanceDriftChart`, and `TimelineZoomBar`.
  - Added 3 unit test suites (`18` new tests): `src/utils/guidanceProjection.test.ts`, `server/screenerMarketDirectory.test.ts`, and `server/adminTokenHelpers.test.ts`, bringing the suite to **67 files / 296 passing tests**.
- **v4.5 Modular Splits, Mobile Touch-Target/Focus Polish & Unit Test Expansion:**
  - Split 11 remaining 400–408 line modules into focused companions (trimmed to `224–355` lines): `server/db/repo/feedbackRepo.ts` (`252`) + `feedbackAdminRepo.ts` (`174`), `src/components/guidance/GuidanceRevisionForm.tsx` (`268`) + `GuidanceRevisionAttributionFields.tsx` (`208`), `src/hooks/useMetricSelectorController.ts` (`338`) + `useMetricInfoPopover.ts` (`98`), `src/utils/valuation/tableHelpers.ts` (`286`) + `peerBaselineHelpers.ts` (`129`), `server/mcp/readToolsStocks.ts` (`286`) + `readToolsMetrics.ts` (`138`), `server/mcp/registerMarketAndWorkspaceTools.ts` (`196`) + `registerWorkspaceTools.ts` (`222`), `src/utils/valuationScenarios/scatterQuadrant.ts` (`293`) + `scatterMetricValue.ts` (`117`), `src/hooks/useCommunityFeedbackData.ts` (`355`) + `communityFeedbackApi.ts` (`85`), `src/components/GuidanceTrailDrawer.tsx` (`235`) + `guidance/GuidanceTrailTimeline.tsx` (`195`), `src/components/thesisMemo/ThesisTrackerList.tsx` (`282`) + `ThesisTrackerHeader.tsx` (`159`), and `src/utils/guidancePdf/pdfExecutiveSections.ts` (`224`) + `pdfExecutiveBanner.ts` (`187`).
  - Hardened mobile touch targets (`h-9 sm:h-8`, `h-8 sm:h-7`, `h-7 sm:h-6`, `p-2 sm:p-1.5`), `aria-pressed` states, and `focus-visible` keyboard rings across `GuidanceRevisionForm`, `GuidanceTrailDrawer`, and `ThesisTrackerList`.
  - Added 3 unit test suites (`17` new tests): `src/utils/cachedStocksModel.test.ts`, `src/utils/guidanceMerge.test.ts`, and `src/utils/guidancePromptParser.test.ts`, bringing the suite to **70 files / 313 passing tests**.
- **v4.6 Modular Splits, Modal/Table A11y Polish & Unit Test Expansion:**
  - Split 11 remaining 386–399 line modules into focused companions (trimmed to `138–362` lines): `src/components/CustomFormulaModal.tsx` (`362`) + `charts/CustomFormulaOperandPicker.tsx` (`76`), `src/components/GuidanceScreenerHub.tsx` (`272`) + `screener/GuidanceScreenerToolbar.tsx` (`163`), `src/hooks/useAppBasketActions.ts` (`326`) + `useBasketPeerListUpserts.ts` (`102`), `src/components/ScreenerMarketExplorerModal.tsx` (`138`) + `hooks/useMarketExplorerState.ts` (`325`), `src/components/charts/FundamentalCagrComparisonPane.tsx` (`252`) + `FundamentalCagrHeader.tsx` (`200`), `src/components/MultiPaneCharts.tsx` (`329`) + `charts/MultiPaneSupplementalPanes.tsx` (`91`), `src/components/cachedStocks/CachedStocksHeaderRow.tsx` (`222`) + `CachedStocksFilterRow.tsx` (`197`), `src/utils/guidance/guidanceOverlayAnchors.ts` (`281`) + `guidanceForwardAnchors.ts` (`123`), `server/mcp/readToolsAnalytics.ts` (`199`) + `readToolsChartSeries.ts` (`204`), `src/components/AppModals.tsx` (`299`) + `AppAdminAndFeedbackModals.tsx` (`197`), and `src/hooks/workspacePersistence/useWorkspaceImportExport.ts` (`207`) + `workspaceSnapshotActions.ts` (`200`).
  - Hardened mobile touch targets (`h-9 sm:h-8`, `h-8 sm:h-7`, `h-7 sm:h-6`, `p-2 sm:p-1`) and `focus-visible` keyboard rings across `CustomFormulaOperandPicker`, `GuidanceScreenerToolbar`, `GuidanceScreenerHub`, `FundamentalCagrHeader`, and `CachedStocksFilterRow`.
  - Added 3 unit test suites (`9` new tests): `src/utils/promptEntryNormalizer.test.ts`, `src/utils/communityFeedbackApi.test.ts`, and `src/utils/scatterMetricValue.test.ts`, bringing the suite to **73 files / 322 passing tests**.
- **v4.7 Modular Splits, Mobile Touch-Target/Focus Polish & Unit Test Expansion:**
  - Split 11 remaining 372–385 line modules into focused companions (trimmed to `171–342` lines): `src/hooks/useExternalLlmPrompt.ts` (`342`) + `externalLlmPromptHelpers.ts` (`117`), `src/components/admin/AdminInboxTab.tsx` (`171`) + `AdminInboxItemCard.tsx` (`258`), `src/utils/priceCorrelationMatrix.ts` (`294`) + `correlationMatrixOrder.ts` (`99`), `src/utils/valuation/valuationSeries.ts` (`278`) + `customMetricSeries.ts` (`124`), `src/utils/guidancePrompt/promptEntryNormalizer.ts` (`237`) + `promptRevisionNormalizer.ts` (`280`), `src/components/charts/ChartPaneLines.tsx` (`194`) + `ChartPaneGuidanceLines.tsx` (`203`), `src/components/SharedCachedStocksTable.tsx` (`266`) + `cachedStocks/CachedStocksToolbar.tsx` (`153`), `src/components/FundamentalScreenerView.tsx` (`274`) + `fundamentalScreener/FundamentalScreenerSelectionBar.tsx` (`158`), `src/hooks/useAppController.ts` (`277`) + `useAppSecondaryActions.ts` (`130`), `src/components/ImportPriceCsvModal.tsx` (`242`) + `ImportPriceCsvDropzone.tsx` (`168`), and `src/components/charts/ChartTooltipContent.tsx` (`279`) + `chartTooltipHelpers.ts` (`110`).
  - Hardened mobile touch targets (`min-h-[36px]–[40px] sm:min-h-0`, `min-w-[36px]–[38px] sm:min-w-0`) and `focus-visible` keyboard rings across `AdminInboxTab`, `AdminInboxItemCard`, `CachedStocksToolbar`, `SharedCachedStocksTable`, `FundamentalScreenerSelectionBar`, `ImportPriceCsvModal`, `ImportPriceCsvDropzone`, and `PeerDirectoryCardsView`.
  - Added 4 unit test suites (`11` new tests): `src/utils/externalLlmPromptHelpers.test.ts`, `src/utils/chartTooltipHelpers.test.ts`, `src/utils/guidanceForwardAnchors.test.ts`, and `src/utils/adminModalUtils.test.ts`, bringing the suite to **77 files / 333 passing tests**.
- **v4.8 Modular Splits, Lazy Doc Chunks, Mobile Polish & Unit Test Expansion:**
  - Split 12 remaining 356–377 line modules into focused companions (`65–328` lines): `src/utils/valuation/coreMetricSpecs.ts` (`169`) + `yearlyAndTtmMetricSpecs.ts` (`214`), `src/utils/fundamentalScreener.ts` (`299`) + `fundamentalScreenerSelection.ts` (`97`), `src/utils/peerListCatalog.ts` (`254`) + `peerListCatalogStats.ts` (`139`), `src/components/CustomFormulaModal.tsx` (`269`) + `hooks/useCustomFormulaBuilder.ts` (`183`), `src/hooks/useGuidanceCrudHandlers.ts` (`253`) + `guidanceCrudHelpers.ts` (`140`), `src/components/ValuationGrowthScatter.tsx` (`328`) + `scatter/scatterDomainHelpers.ts` (`65`), `src/components/peerDirectory/PeerDirectoryCardsView.tsx` (`211`) + `PeerDirectoryCardHeader.tsx` (`203`), `src/components/peerDirectory/PeerDirectoryRowActions.tsx` (`250`) + `PeerDirectoryRowMetaButtons.tsx` (`154`), `src/components/screener/ScreenerDataTableCard.tsx` (`298`) + `screenerTableHelpers.ts` (`72`), `server/yahoo/priceNormalize.ts` (`110`) + `priceCsvParser.ts` (`259`), `server/stockService.ts` (`283`) + `stockServiceHelpers.ts` (`101`), and `src/components/llmPrompt/LlmPromptLeftPanel.tsx` (`276`) + `LlmPromptCustomizer.tsx` (`98`).
  - Converted static `?raw` markdown imports in `src/components/docs/markdownParser.ts` into per-tab lazy dynamic `import()` loaders cached in memory by `DocumentationModal.tsx`, slashing `DocumentationModal-*.js` from **`243.41 kB` (`84.82 kB` gzip)** to **`21.69 kB` (`5.45 kB` gzip)** (**-91.1%**), splitting each doc into an on-demand chunk (`MCP` `9.03 kB`, `UM` `26.28 kB`, `FS` `38.56 kB`, `RS` `41.51 kB`, `TP` `46.38 kB`, `DS` `64.72 kB`), and trimming `index-*.js` to **`286.99 kB` (`72.52 kB` gzip)**.
  - Hardened mobile touch targets (`min-h-[34px]–[36px] sm:min-h-0`, `min-w-[36px] sm:min-w-0`) and `focus-visible` keyboard rings across `CustomFormulaModal`, `PeerDirectoryCardHeader`, `PeerDirectoryRowActions`, `PeerDirectoryRowMetaButtons`, `ScreenerDataTableCard`, `LlmPromptLeftPanel`, `LlmPromptCustomizer`, and `DocumentationModal`.
  - Added 6 unit test suites (`19` new tests): `server/stockServiceHelpers.test.ts`, `server/db/rowMappers.test.ts`, `src/utils/guidanceCrudHelpers.test.ts`, `src/utils/screenerTableHelpers.test.ts`, `src/utils/scatterDomainHelpers.test.ts`, and `src/utils/peerLoaderHelpers.test.ts`, bringing the suite to **83 files / 352 passing tests**.
- **v4.9 Modular Splits, Lazy Sub-Panel Trimming, Mobile Polish & Unit Test Expansion:**
  - Lazy-loaded conditional panels, charts, forms, and non-default tabs inside `GuidanceSection.tsx` (`149.79 kB` → **`86.91 kB`**, `17.58 kB` gzip, **`-42.0%`**) and `PeerStudyLauncher.tsx` (`178.39 kB` → **`123.84 kB`**, `21.32 kB` gzip, **`-30.6%`**); main entry bundle `index` stands at **`288.22 kB`** (`72.70 kB` gzip) built in `3.11s` with zero `>500 kB` warnings.
  - Split 12 remaining 344–355 line modules into focused companions (`61–321` lines): `src/hooks/useCommunityFeedbackData.ts` (`284`) + `useStockRequestQueue.ts` (`148`), `src/components/peerMatrix/PeerMatrixMetricRow.tsx` (`321`) + `peerMatrixRowHelpers.ts` (`67`), `src/components/CashConversionPanel.tsx` (`298`) + `cashConversion/cashConversionHelpers.ts` (`81`), `src/components/TimelineZoomBar.tsx` (`302`) + `charts/timelineZoomHelpers.ts` (`111`), `src/components/relativeValuation/RelativeValuationParts.tsx` (`275`) + `RelativeValuationTooltip.tsx` (`80`), `src/components/ScenarioValuationTable.tsx` (`249`) + `scenarios/ScenarioControlsBar.tsx` (`143`), `src/components/TopBar.tsx` (`259`) + `topbar/TopBarNavLinks.tsx` (`132`), `src/components/guidance/GuidanceEntryForm.tsx` (`237`) + `GuidanceBasisAndValueFields.tsx` (`160`), `server/routes/peerAndStockRoutes.ts` (`243`) + `stockRefetchRoutes.ts` (`124`), `src/utils/chartFormulaParser.ts` (`287`) + `chartFormulaTemplates.ts` (`61`), `src/utils/peerMatrixHeatmap.ts` (`247`) + `peerMatrixHeatmapConfig.ts` (`116`), and `server/screener/screenerTableParser.ts` (`227`) + `screenerHtmlMeta.ts` (`138`).
  - Hardened mobile touch targets (`min-h-[32px]–[36px] sm:min-h-0`, `min-w-[32px]–[36px] sm:min-w-0`) and `focus-visible` keyboard rings across `TopBar`, `TopBarNavLinks`, `PeerMatrixMetricRow`, `CashConversionPanel`, `ScenarioControlsBar`, `RelativeValuationParts`, `GuidanceEntryForm`, and `GuidanceBasisAndValueFields`.
  - Added 6 unit test suites (`20` new tests): `server/priceCsvParser.test.ts`, `server/screenerTableParser.test.ts`, `src/utils/peerListHandlersHelpers.test.ts`, `src/utils/peerMatrixRowHelpers.test.ts`, `src/utils/cashConversionHelpers.test.ts`, and `src/utils/timelineZoomHelpers.test.ts`, bringing the suite to **89 files / 372 passing tests**.
- **v5.0–v5.1 Persisted Radar Matrix Weights, HTML Snapshot Parity & Sub-300-Line Modularization:**
  - Persisted Multi-Axis Peer Radar Matrix custom pillar weights (`equitypeerpace.radarWeights.v1` via `src/utils/peerRadar/radarMatrixStorage.ts`, `34` lines) alongside debounced cross-device Firestore `/userResearch/{uid}.radarWeights` sync (`firebaseResearchPayloads.ts`, `firestore.rules` `isValidRadarWeights`, `firebase-blueprint.json`, `useAppWorkspaceState.ts`, `useWorkspaceCloudSync.ts`) and active `radarWeights` propagation into standalone read-only **HTML Snapshots** (`snapshotPayload.ts` + `snapshotClientMatrix.ts` rendering `#radar-matrix-weights-note`).
  - Hardened early post-reload study reopening (`usePeerHydration.ts`, `useAppBasketActions.ts`, `useWorkspaceBootstrap.ts`) so clicking **Reopen Study** before `/api/workspace/bootstrap` completes hydrates full stocks directly from `POST /api/stocks/batch` without overwriting full peers with bootstrap summaries.
  - Split **all 16 remaining `335+`-line source files cleanly under 300 lines** (preserving backward-compatible barrel re-exports): `src/types/guidance.ts` (`2`) → `guidanceCore.ts` (`154`) + `guidanceAnalytics.ts` (`245`), `src/utils/focalPeerRadar.ts` (`174`) + `focalPeerRadarHelpers.ts` (`191`), `src/utils/guidance/guidanceProjection.ts` (`269`) + `guidanceProjectionValuation.ts` (`83`), `src/lib/firebasePayloads.ts` (`166`) + `firebasePeerListPayloads.ts` (`195`), `server/adminAuth.ts` (`284`) + `server/admin/adminSessionTokens.ts` (`87`), `src/components/correlation/useCorrelationMatrixD3.ts` (`227`) + `correlationD3Labels.ts` (`160`), `src/hooks/useExternalLlmPrompt.ts` (`288`) + `useExternalLlmPromptPrefsSync.ts` (`69`), `src/components/guidance/GuidanceHeaderBar.tsx` (`2`) → `GuidanceSectionHeader.tsx` (`95`) + `GuidanceCredibilityToolbar.tsx` (`248`), `src/utils/valuationScenarios/scenarioModels.ts` (`232`) + `scenarioStorageAndExport.ts` (`131`), `server/db/repo/stockAndMarketRepo.ts` (`230`) + `stockSummaryRepo.ts` (`116`), `src/utils/guidancePrompt/promptBuilder.ts` (`163`) + `promptSchemaTemplate.ts` (`188`), `src/components/thesisMemo/ThesisMemoEditor.tsx` (`281`) + `ThesisMemoEditorHeader.tsx` (`100`), `src/hooks/useMetricSelectorController.ts` (`275`) + `useMetricSelectorKeyboard.ts` (`119`), `src/components/screenerMarket/MarketCompaniesTable.tsx` (`240`) + `MarketCompanyRow.tsx` (`116`), `src/components/charts/EpsCagrComparisonPane.tsx` (`236`) + `EpsCagrBarChart.tsx` (`155`), and `server/mcp/writeToolsStocks.ts` (`243`) + `writeToolsStockImports.ts` (`111`). Zero non-test source files in `src/` or `server/` exceed 334 lines.
  - Expanded unit coverage (`peerRadarMatrix.test.ts`, `htmlSnapshotExport.test.ts`, `firebasePayloads.test.ts`, `firestore.rules.test.ts`), bringing the suite to **90 files / 378 passing tests** across `58` node:test suites.
- **v5.2 Shareable URL Deep Links & Complete Sub-300-Line Modularization:**
  - Added **Shareable Study Deep Links** via pure URL serializer/parser `src/utils/studyUrlParams.ts` (`107` lines, `sanitizeUrlTicker`, `parseStudyUrlParams`, `buildStudyUrlSearch`, `buildShareableStudyUrl`), `src/hooks/useStudyUrlSync.ts` (`124` lines, live `window.history.replaceState` synchronization, React StrictMode-safe initial deep-link commit & abort guards, automatic `?` reset on **Home**), `src/hooks/useStudyListOpener.ts` (`179` lines, setting `preferredFocal` immediately before async `/api/stocks/batch` hydration), and a 1-click **Copy Link** (`copy-study-link-btn`) button inside `src/components/peerBasket/BasketWorkspaceActions.tsx` (`210` lines).
  - Completed **100% sub-300-line codebase modularization** (`find src server -type f \( -name '*.ts' -o -name '*.tsx' \) ! -name '*.test.*'` returns **0 files exceeding 300 lines**), decomposing oversized modules into focused companions including `src/App.tsx` (`164`) + `src/components/workspace/AppWorkspaceMain.tsx` (`189`) + `WorkspaceTopChrome.tsx` (`181`), `src/components/PeerComparisonMatrix.tsx` (`212`) + `src/components/peerMatrix/PeerMatrixHeader.tsx` (`159`) + `PeerMatrixTabPanels.tsx` (`237`), `src/components/PeerBasketBar.tsx` (`234`) + `BasketWorkspaceActions.tsx` (`210`) + `SaveBasketListForm.tsx` (`99`), `src/components/charts/ChartPaneCard.tsx` (`267`) + `ChartPaneHeaderActions.tsx` (`204`) + `chartPaneDerived.ts` (`154`), `src/hooks/useGuidanceSnapshotActions.ts` (`117`), `src/hooks/useChartLayoutActions.ts` (`151`), `src/hooks/useRelativeValuationState.ts`, `src/hooks/workspacePersistence/useCloudResearchSync.ts` (`149`), and `server/mcp/registerPrompts.ts` (`100`).
  - Added `src/utils/studyUrlParams.test.ts`, bringing automated unit verification to **91 test files / 386 passing tests across `61` node:test suites** alongside E2E **TC-36** (`tests/e2e/smoke.mjs`).
- **v5.5 Notes Hub Bulk Actions, Screener Strategy Presets & Zero-Match Tips:**
  - Added **Notes Hub Bulk Actions** via `src/utils/globalNotesBulk.ts`, `src/components/notesHub/NotesHubBulkBar.tsx`, `useNotesHubBulk.ts`, `useNotesHubExports.ts`, and `NotesHubEmptyState.tsx` (per-row/mobile-card/select-all checkboxes, bulk add/remove tag, set conviction/stance, **Study (N)**, inline `Clear (N)` confirmation, live feedback banner, and `>= 36px` mobile touch targets).
  - Added **Fundamental Screener Strategy Presets & Zero-Match Diagnostic Tips** via `src/utils/fundamentalScreenerPresets.ts`, `src/components/fundamentalScreener/ScreenerStrategyPresetsBar.tsx`, and `useFundamentalScreenerState.ts` (`Value`, `Quality`, `Growth`, `Dividend` presets, `diagnoseZeroMatchFilters` flagging statement-derived `summary_gap` metrics with 1-click **Remove** and **Reset all filters**).
  - Preserved **0 non-test `.ts`/`.tsx` files > 300 lines** across **`530`** non-test files, and added `globalNotesBulk.test.ts` + `fundamentalScreenerPresets.test.ts` (**94 test files / 398 passing tests across `61` suites**) alongside E2E **TC-39**.

### 4.9 Research Thesis Memo & Screener Growth Engine (`src/utils/researchThesis.ts`)
- **Thesis & Conviction Tracker (`ThesisMemoPanel.tsx`):** Manages `conviction`, `stance`, Buy Zone / Exit Target `%` distances to CMP, structured notes (`Core Thesis`, `Key Catalysts`, `Key Risks`), basket CSV export, one-page A4 `jsPDF` Research Memo export (`equitypeerpace-memo-<ticker>.pdf`), and per-ticker Firestore sync (`/userResearch/{uid}/theses/{tickerId}` via `sanitizeTickerDocId`).
- **Screener YoY / QoQ Growth & Density Toggle (`ScreenerTables.tsx`, `405` lines → `screener/ScreenerDataTableCard.tsx`):** Computes exact-month quarterly YoY, sequential QoQ, and annual TTM-vs-prior-FY deltas, returns percentage-point (`pp`) differences for `%` rows, maps zero-base division to `NM`, provides a persisted **Std / Compact** row-density toggle (`StatementDensity = 'comfortable' | 'compact'`, `equitypeerpace.statementDensity.v1`, exposing `data-density` on `<table>`), and exports active table CSVs matching the displayed mode.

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
