# EquityPeerPace — Test Plan (TP)

**Document ID:** EPP-TP-001  
**Version:** 3.1  
**Product:** EquityPeerPace  
**Verification Strategy:** Deterministic Unit Tests (`node:test`) + Static Build/Lint + Headless Browser E2E Verification

---

## 1. Test Objectives & Quality Gates

Every EquityPeerPace release must satisfy four mandatory gates prior to sign-off:
1. **Unit Test Gate (`npm run test:unit`):** 100% pass rate (`167/167` tests across `35` test files) covering financial math, historical valuation bands & AST custom formulas, scatter/scenarios/events, relative valuation ratios, cash conversion & working capital efficiency, thesis memo, global notes hub, guidance & fundamental screeners (`guidanceScreener`, `fundamentalScreener` custom numeric/sector filters & multi-select custom baskets), Screener YoY/QoQ growth, guidance, drift, radar normalization, CSV export, percentile heatmap, D3 correlation math & clustering, scalable 250+ peer group catalog indexing/facets/pagination, cached stocks & permissions helpers, market filtering, chart & guidance PDF exports, HTML snapshot, Firebase config resolution, feedback/PII sanitization, database repository, User & Admin Auth RBAC, Screener/price parsers, MCP Server tools/resources/prompts/auth, and Firestore security rules (6 collections).
2. **TypeScript & Production Build Gate (`npm run build`):** Zero compilation or bundling errors.
3. **Static Lint Gate (`npm run lint`):** Zero TypeScript errors (`tsc --noEmit`).
4. **Headless Browser Verification (`npm run test:e2e`):** Automated Playwright suite (`tests/e2e/smoke.mjs`) validating desktop (`1440×900`) and mobile (`390×844`) viewports across Home, Guidance & Fundamental Screener tabs (2,591 cached stocks, sector dropdown, collapsible custom numeric range filters, clear filters, search, pagination, multi-select checkboxes, inline Save as Peer List with intercepted `POST /api/peer-lists`, and mobile ranges + checkbox selection), Notes Hub, Active Study, Thesis sync, D3 Correlation Matrix, External LLM Prompt Modal stay-open + auto-advance queue (route-intercepted PUTs), and chart timeframe (`1Y`/`3Y`/`5Y`) & peer visibility toggle fade/scale transitions (`motion-reduce:transition-none`) with zero uncaught console errors and zero horizontal overflow.

---

## 2. Automated Unit Test Matrix (35 Test Files · 167 Tests)

| Suite | Module Covered | Key Test Cases |
| :--- | :--- | :--- |
| **Valuation, Zoom & Base Radar** | `src/utils/valuation.test.ts` | Reporting lag offsets, period-end parsing, rolling TTM P/E, quarterly valuation multiples, `getMetricDerivationNote` (TTM & Valuation only), `getInitialZoomWindowForTimeframe` (13Q→4Q default), linear interpolation vs. actual dots, zoom/pan bounds, Peer Radar normalization, `shouldAdoptSavedChartPanes` (legacy/canonical defaults vs. explicit custom panes) |
| **Focal vs. Peer Avg Radar (5-Axis)** | `src/utils/focalPeerRadar.test.ts` | 5-axis extraction (`OPM %`, `Sales Growth`, `EPS Growth`, `RoCE %`, `ROE %`), focal vs. peer-group average calculation, `0–100` normalization, single-stock & tie guards, YoY 4Q/FY/TTM fallback |
| **Peer Matrix Bulk CSV Export** | `src/utils/peerMatrixCsvExport.test.ts` | `escapeCsvCell` RFC 4180 quoting & formula-injection neutralization (preserving signed numbers), 28-column `generatePeerMatrixCsv` UTF-8 BOM grid, `getPeerMatrixCsvFilename` deterministic naming |
| **Peer Matrix Percentile Heatmap** | `src/utils/peerMatrixHeatmap.test.ts` | `computeMetricPercentiles` mid-rank tie handling, `P/E` direction inversion (`lower = greener`, `positiveOnly`), `ROCE/ROE` blended score, 5-tier style mapping & ordinal labels |
| **D3 Price Correlation Matrix** | `src/utils/priceCorrelationMatrix.test.ts` | `computePearsonCorrelation` (`+1`, `-1`, orthogonal, `< 4` overlap & zero-variance guards), ISO-week Monday key alignment across feed day offsets, `1Y` vs. `ALL` lookbacks, `clustered` & `avg_corr` ordering, band styling |
| **Metric Guides & Keyboard Nav** | `src/utils/metricGuides.test.ts` | 100% `MetricKey` coverage in `METRIC_GUIDES`, category-preserving search filtering, keyboard navigation (`ArrowDown`/`ArrowUp`/`PageDown`/`PageUp`/`Home`/`End`) |
| **Vector Chart PDF Export & Default Panes** | `src/utils/pdfChartExport.test.ts` | Sector-adaptive 24-metric defaults (Retail 22, Bank with NPA, Mixed 24), no duplicate `stock_price`, WinAnsi `sanitizePdfText`, multi-page `%PDF-` generation with filters & guidance overlays |
| **Guidance & Revision PDF Report** | `src/utils/guidancePdfExport.test.ts` | `getGuidancePdfFilename` sanitization, multi-page A4 portrait PDF generation (`%PDF-`) covering targets, chronological Q1→Q4 revision trails, drivers, archived AI snapshots, empty-state safety, & WinAnsi `Rs.` normalization |
| **Guidance, Heatmap & Drift** | `src/utils/guidance.test.ts` | 10-metric Screener lookups & chart overlays, direction-aware verdicts & drift bias, dynamic heatmap/drift rows, H1/H2 normalization, Direct vs. Estimated basis, structured speaker attribution, non-destructive `mergeManagementGuidance`, legacy key migration |
| **Workspace Persistence (v2)** | `src/utils/localWorkspaceDb.test.ts` | `createWorkspaceExportJson` round-trip serialization (including large 25+ ticker baskets & `savedPeerLists` with zero 15-stock truncation), `parseWorkspaceImportJson` v1/v2 & legacy `PeerPace` import, invalid/empty snapshot rejection, timestamp formatting |
| **Scalable Peer Group Catalog** | `src/utils/peerListCatalog.test.ts` | `computePeerListCacheStats` (`ready`/`partial`/`uncached`), `buildSectorFacets` with live counts, `buildAlphaBuckets` (`A–Z`/`#`), multi-field `filterAndSortPeerLists` across 250+ peer groups (single-stock to 55+ stock lists), and `paginateItems` |
| **Read-Only HTML Snapshot** | `src/utils/htmlSnapshotExport.test.ts` | `buildReadOnlySnapshotPayload`, `sanitizeHttpUrl` (`http:`/`https:`-only), `serializeJsonForScriptTag` XSS escaping, zero-CDN, zero-API, zero-mutation HTML invariants |
| **Screener Market Filtering** | `src/utils/screenerMarketFilter.test.ts` | Nulls-last column sorting, multi-column Min/Max numeric range filtering, sort direction cycling, industry search & sort |
| **Firebase Client Config Resolution** | `src/lib/firebaseConfig.test.ts` | `VITE_FIREBASE_API_KEY` resolution paired with non-secret `DEFAULT_FIREBASE_PUBLIC_CONFIG`, explicit `VITE_FIREBASE_*` overrides, optional local file merge, clean unconfigured Guest Mode fallback (`isConfigured: false`) |
| **Feedback Validation & PII Stripping** | `src/utils/feedback.test.ts` | Multi-category submission validation, ticker & voter-key normalization, unclamped large-basket `activeTickers` diagnostics, `stripFeedbackItemForPublicRoadmap` & `stripFeedbackItemForStockQueue` PII exclusion |
| **Server Parsers & Market Scraper** | `server/yahooFinance.test.ts`, `server/screenerParser.test.ts`, `server/screenerMarket.test.ts` | Yahoo/backup weekly grid alignment, CSV upload parsing, 1st-level Screener table extraction, `/market/` industry & company HTML parsing |
| **Shared DB Repository & Feedback Store** | `server/db/repository.test.ts`, `server/db/feedback.test.ts` | Drizzle SQLite/libSQL CRUD for all 9 tables (`stocks`, `stock_guidance`, pre-refetch `guidance_snapshots`, `screener_market_cache`, `peer_lists`, `user_chart_settings`, `app_config`, `feedback_items`, `feature_upvotes`), atomic upvote toggle dedup, and stock queue resolution |
| **User & Admin Auth RBAC** | `server/adminAuth.test.ts` | First-run scrypt claim, `ADMIN_PASSCODE` login, invalid passcode rejection, 12h Bearer token verification, Firebase Admin Google ID token & `email_verified` enforcement, and `verifyAuthenticatedUser` gating for signed-in Google users/Admins vs. anonymous guests |
| **Chart Enhancements, Custom AST & Cross-Peer Scorecard** | `src/utils/chartEnhancements.test.ts` | Historical valuation bands (`P50`, `±1σ`, `Z-score`), recursive-descent AST arithmetic parser (safe eval-free parsing, division-by-zero & `isStepSeries` dependency inference), built-in/custom chart layouts, and `buildCrossPeerGuidanceScorecard` aggregation |
| **Valuation Scatter, Scenarios, Events & Sector LLM Prompts** | `src/utils/valuationScenarios.test.ts` | 15-metric scatter extraction & basket medians, Bull/Base/Bear Forward P/E (`projectedEpsMid`) & EV/EBITDA (`projectedEbitdaMid`, bank exclusion) bridges, `buildChartEventMarkers` weekly pin alignment, and `SECTOR_TEMPLATE_OPTIONS` prompt customization (override archetype, toggles, custom focus) |
| **Thesis Memo & Screener YoY/QoQ Growth** | `src/utils/researchThesis.test.ts` | Conviction/stance persistence helpers, Buy Zone / Exit Target `%` distance math, Screener exact-month YoY / sequential QoQ / annual TTM deltas, `pp` margin changes, zero-base `NM` handling, and Research Memo CSV/PDF export helpers |
| **Global Notes & Buy-Zone Hub** | `src/utils/globalNotesHub.test.ts` | Cross-basket row builder, Buy-Zone / Near-Buy / High-Conviction / Avg Exit Upside KPI math, filter chips, sorting (`buy_distance`, `exit_upside`, `conviction`, `updated`, `ticker`), search, and RFC 4180 CSV export |
| **Guidance Screener** | `src/utils/guidanceScreener.test.ts` | `isGuidanceRaised` and `isHighHitRate` thresholds (`>= 75%` across `>= 2` evaluated periods), summary KPI counts, filter chips (`raised`, `high_hit`, `raised_and_high`, `conservative`, `lowered`), search, and sorting |
| **Fundamental Screener** | `src/utils/fundamentalScreener.test.ts` | Summary stock extraction from `cachedPeersByTicker`, guidance/note flags, filter chips (`has_guidance`, `high_roce`, `low_pe`, `large_cap`, `in_notes`), industry dropdown counts, custom numeric range filters (`minRoce`, `minRoe`, `maxPe`, `minMcapCr`, null/negative P/E exclusion), `parseOptionalFilterNumber`, `countActiveCustomFilters`, multi-select custom basket helpers, null-last sorting, search, and 50-row pagination clamping |
| **Chart Vertical Zoom & Launcher Helpers** | `src/utils/chartVerticalZoom.test.ts`, `src/utils/cachedStocksTable.test.ts`, `src/utils/peerListPermissions.test.ts`, `src/utils/stockSummaryHydration.test.ts` | Chart vertical Y-axis zoom bounds, cached stocks table filtering/sorting, peer list visibility/edit permissions, and stock summary hydration helpers |
| **Relative Valuation Ratios** | `src/utils/relativeValuation.test.ts` | Aligned A÷B ratio calculation (`P/E`, `EV/EBITDA`, `P/B`, `MCap/Sales`), `median`/`±1σ`/`Z-score` math, identical-ticker & missing-EBITDA guards, and CSV export |
| **Cash Conversion & Working Capital** | `src/utils/cashWorkingCapital.test.ts` | Annual FY row extraction (excluding `TTM`), Capex derivation (`Δ Fixed Assets + CWIP`), FCF & conversion ratios, `3Y Avg CFO/PAT %`, YoY CCC delta, bank/NBFC flag, and CSV export |
| **MCP Server & Auth** | `server/mcp/mcpServer.test.ts` | Timing-safe `MCP_API_KEY` + Admin token verification, guest read-only write blocking, full MCP protocol round-trip across all 27 tools (including unlimited 20+ ticker `save_peer_list`, safe `getMetricGuide` lookup, & 140/100 char field bounds), 5 resources/templates (including path-traversal protection), and 3 research prompts |
| **Firestore Security Rules** | `firestore.rules.test.ts` | Structural & adversarial validations covering all 6 collections: `/users`, `/userSettings`, `/peerLists` (`public`/`private`, `+1 cloneCount`, 1+ unlimited tickers with 20-stock pass, `name <= 140`, `sectorTag <= 100`), `/admins`, `/userResearch/{uid}` (native Maps/Lists bounds), and `/userResearch/{uid}/theses/{tickerId}` (`sanitizeTickerDocId`, field length clamping, round-trip hydration) |

---

## 3. Functional & Integration Test Cases

### TC-01: EquityPeerPace Identity & Lazy-Load Startup
- **Steps:** Open app root `/` on a fresh browser session; monitor `/api/*` network calls.
- **Expected:** Top Bar displays **EquityPeerPace**; `GET /api/workspace/bootstrap` hydrates cached stocks/lists without triggering any external Screener/Yahoo/Gemini calls on initial load; **Peer Study Launcher** displays cleanly.

### TC-02: Shared DB Hydration, IndexedDB Cache & `Sync Local → DB`
- **Steps:**
  1. Inspect cache badge (`SQLite DB` or `Turso DB`: `X stocks · Y lists`).
  2. When local Browser IndexedDB holds stocks absent from the server DB and Admin is unlocked, click **Sync Local (N) → DB**.
  3. Reload the page.
- **Expected:** Local stocks & lists import into shared DB via `POST /api/db/import-local` without upstream scraping and persist across sessions.

### TC-03: Portable Workspace Save / Load JSON Round-Trip (`v2`)
- **Steps:** Click **Save JSON**, clear active study, reload via **Load JSON**, and test malformed JSON error handling.
- **Expected:** Valid v1/v2 snapshots restore peers, charts, guidance, and saved lists cleanly; malformed JSON triggers an inline error alert without clearing active state.

### TC-04: Guidance Drift Trend Chart & Dynamic Metric Toggles
- **Steps:** Navigate to `#guidance`, inspect the 4-quarter **Guidance Drift Trend** chart (`0%` baseline) and toggle active metric curves on/off (including inverted lower-is-better metrics).
- **Expected:** Curves toggle instantaneously while preserving at least 1 active curve; tooltips show Guided Midpoint, Actual, `Est.` badge, and direction-aware bias.

### TC-05: Peer Matrix Bulk CSV Export & Basket Percentile Heatmap (`Metrics & Radar` Tab)
- **Steps:**
  1. Load 4+ peers in `#comparison` (`Metrics & Radar` tab).
  2. Click **Heatmap** (`toggle-peer-matrix-heatmap-btn`) and inspect table cell tiers, `P/E` inversion (lowest positive P/E shaded emerald), `CMP` remaining unshaded, and the bottom quintile legend.
  3. Click **Export CSV (N)** (`export-peer-matrix-csv-btn`).
- **Expected:** Cells color-code across 5 accessible quintiles in both Light & Dark themes with ordinal percentile tooltips; `.csv` downloads with 28 columns, UTF-8 BOM, and formula-escaped text fields.

### TC-06: 5-Axis Focal vs. Peer Group Radar
- **Steps:**
  1. Verify the 5 radar axes (`OPM %`, `Sales Growth`, `EPS Growth`, `RoCE %`, `ROE %`) render side-by-side (`lg:col-span-5`).
  2. In **`vs Peer Avg`** mode, hover axes to verify focal vs. peer-group average percentages, delta `%`, and `X/5 metrics ahead` footer summary.
  3. Switch to **`All Peers`** and click another ticker chip.
- **Expected:** Polygons update cleanly, clicking a ticker updates `focalTicker` across table/radar/charts/tables, and `< 1024px` viewports stack vertically with zero horizontal overflow.

### TC-07: D3 Historical Weekly Price Correlation Matrix (`Correlation Matrix` Tab)
- **Steps:**
  1. Switch to **Correlation Matrix** (`peer-matrix-tab-correlation`) with a 7+ peer basket (e.g., mixed Retail & IT stocks).
  2. Verify `[data-testid="d3-correlation-matrix-svg"]` renders $N \times N$ cells, top column labels rotate `-38°` without clipping SVG bounds, and luminance-adjusted cell labels remain legible in both Light & Dark themes.
  3. Toggle **Order** (`Basket` → `Clustered` → `Avg r`) and **Lookback** (`1Y` → `3Y` → `5Y` → `All`).
  4. Hover an off-diagonal cell and verify crosshair highlighting (`opacity: 1` for active row/column, `0.45` elsewhere) and live `[data-testid="d3-correlation-hover-readout"]` update.
- **Expected:** `Clustered` groups correlated peers cleanly along the diagonal with smooth 300ms transitions; co-movement cards report exact Most Correlated Pair, Best Diversifier, and Basket Average Correlation.

### TC-08: Screener.in Market & Industry Explorer
- **Steps:** Open **Screener Market**, filter industries by search & sort (`ROCE % ↓`), open an industry, apply Min/Max range filters and `>= 1,000 Cr` quick filter, select 4 stocks, and click **Save & Study**.
- **Expected:** Filter chips apply/remove cleanly, selected stocks save into a new Peer List and open in study mode.

### TC-09: Multi-User Firebase Auth, Public/Private Galleries & Cloud Settings Sync
- **Steps:**
  1. Sign in with Google (`Sign In`), create one `Public` list and one `Private` list, customize chart panes/timeframe.
  2. Inspect Public Gallery while signed out / from another user session; click **Clone** while signed in.
- **Expected:** `Private` lists are completely hidden from other users; `Public` lists appear in Community Gallery and increment `cloneCount` by `+1` on clone; signed-in chart settings hydrate across devices.

### TC-10: Admin RBAC & Granular Refetches + Guidance Snapshot Restore
- **Steps:** Click **Refetch Prices** while locked; unlock **Admin** via verified Google Admin or scrypt password; run **Refetch Guidance** and open **Snapshot History**.
- **Expected:** Locked state opens Admin prompt safely without calling upstream APIs; unlocked **Refetch Prices** preserves Screener fundamentals; **Refetch Guidance** archives previous `ai_web` entries into `guidance_snapshots` (restorable on demand) while keeping manual entries intact.

### TC-11: Sector-Adaptive 24-Metric Stack, Metric Guides, Default Zoom, PDF & Read-Only HTML Snapshot
- **Steps:** Load non-bank vs. bank baskets, search metrics with keyboard shortcuts (`ArrowDown`/`PageDown`/`Enter`/`Escape`), inspect derived formula banners & `13Q→4Q` zoom window, and trigger **Export PDF**, **Share HTML**, and **Docs** modal (`RS`..`MCP` tabs & search).
- **Expected:** Bank/non-bank panes adapt without duplicates; vector PDF renders crisply at 400%; offline `.html` works via `file://` with 0 network requests; **Docs** modal renders all 6 `/docs/*.md` specs cleanly in Light & Dark modes.

### TC-12: Company Guidance & Revision History PDF Export
- **Steps:** Load a company with guidance targets, multi-quarter revisions, operational drivers, and archived AI snapshots; click **`PDF`** (`export-guidance-pdf-btn`) in `#guidance` without opening the snapshots drawer first.
- **Expected:** `/api/stocks/:ticker/guidance/snapshots` hydrates fresh archived snapshots automatically; browser downloads `EquityPeerPace_Guidance_<TICKER>_<YYYY-MM-DD>.pdf` with valid `%PDF-` bytes containing all 6 report sections, and an inline confirmation notice appears in Light & Dark modes.

### TC-13: Community Feedback, Public Feature Roadmap, Stock Queue & Admin Inbox
- **Steps:**
  1. Sign in with Google (or unlock Admin), open **Feedback** (`CommunityFeedbackModal`), submit a **Feature Request** and a **Stock Request** (`DMART`).
  2. Switch to **Feature Roadmap** and upvote the feature request; verify **Stock Request Queue** shows `Pending Admin Fetch`.
  3. Unlock **Admin** and switch to **Inbox**, filter submissions, post an **Admin Note**, and click **Fetch Stock** for `DMART`.
- **Expected:** Public endpoints never expose submitter emails or UIDs; duplicate upvotes toggle cleanly via `feature_upvotes`; once fetched by Admin, the Stock Queue updates to **Fetched & Cached** with a working **Load in Study** action.

### TC-14: Guest Read-Only Mode, Login-Gated Mutations & Global Home / Logout Navigation
- **Steps:**
  1. Open EquityPeerPace without signing in; verify Top Bar shows `Guest · Sign In`, **Home**, and **Docs** (with **Charts**, **Peer Matrix**, **Guidance**, and **Financials** hidden until a study opens), then launch a cached study from **Starter Sector Templates** (`Open Instant`) or **Shared Cached Stocks**.
  2. Verify all four section links now appear in the Top Bar, Guest can inspect charts, Peer Matrix, Guidance, Financial Statements, Public Roadmap, and Stock Request Queue, and clicking **Peer Matrix** / **Financials** from **Home** (`topbar-home-btn`) exits the launcher and smooth-scrolls to that section.
  3. Attempt unauthenticated `POST /api/feedback` and `POST /api/roadmap/:id/upvote` via API, and open **Feedback** -> **Send Feedback / Bug** and **Stock Request Queue** in the UI.
  4. Click **Home** in modal headers (`feedback-modal-home-btn`, `market-modal-home-btn`, `docs-modal-home-btn`), click **Home** (`topbar-home-btn`) from Study View, and test **Sign Out** / **Lock Admin Session**.
- **Expected:** On initial load (`peerCount === 0`), study section links stay hidden with zero dead anchors; once a study loads, cached reads return HTTP `200` and section links smoothly exit **Home** when clicked; unauthenticated feedback/stock-request/upvote API calls return HTTP `401` (`requiresLogin: true`) with inline **Sign in with Google** prompts in UI; clicking **Home** or signing out/locking Admin closes open modals and returns cleanly to `PeerStudyLauncher` with zero console errors.

### TC-15: Scalable 250+ Peer Group Directory, Unlimited Basket Size (1+ Stocks) & Quick Switcher
- **Steps:**
  1. Populate 250+ peer groups (including 1-stock lists, 20–55+ stock sector lists, and long NSE Level-4/5 names up to 140 chars / sector tags up to 100 chars).
  2. Verify `PeerGroupDirectory` defaults to paginated **Table** view (`25` rows/page), test **Left Sector Facet Sidebar** filtering, **A–Z Jump Bar**, **Cache Readiness** chips (`Ready Instant`, `Partial`, `Uncached`), `/` keyword search across ticker/sector/name, and toggle to **Cards** view (verifying wrapped 10-ticker preview + `+N more` with zero horizontal clipping).
  3. Create and open both a **1-stock** peer group and a **20+ stock** peer group via `New Custom List` and `Peer Lists (N)` **Quick Switcher** (`↑`/`↓`/`Enter`, `Ready instant only`).
- **Expected:** Directory stays fast with zero layout overflow; single-stock studies and 20–55+ stock baskets save, reload, and scroll cleanly inside `PeerBasketBar` (`max-h-32`) with no 15-stock cap.

### TC-16: Model Context Protocol (MCP) Server Streamable HTTP & Auth Gating
- **Steps:**
  1. Query `GET /api/mcp/info` and connect to `POST /mcp` without an auth header; invoke read-only tools (`get_workspace_summary`, `compare_peers`, `list_peer_lists`) and read `equitypeerpace://docs/MCP`.
  2. Attempt privileged write tool `save_peer_list` without credentials, then retry with valid `Authorization: Bearer <MCP_API_KEY>` (saving a 20-ticker list) and with `MCP_READ_ONLY=true`.
- **Expected:** Unauthenticated callers access all 16 read-only tools and 5 resources cleanly while write/fetch calls are rejected; valid `MCP_API_KEY` or Admin credentials authorize writes (respecting `MCP_READ_ONLY=true` override) with zero server secrets exposed.

### TC-17: Historical Valuation Bands, Custom Formula Ratios, Saved Layouts & Inline Events
- **Steps:** Toggle **`Bands: On`** on a P/E or EV/EBITDA pane; open **`Custom Ratio`** and create a formula using built-in metric chips; save a custom layout under **`Layouts`** and apply a built-in preset; toggle **`Events: On`** and hover a vertical dashed event pin; minimize/expand individual panes.
- **Expected:** `P50`, `±1σ`, and `Z-score` strip display cleanly; custom ratio plots without `eval`/`new Function`, respects `isStepSeries`, and persists across reloads; saved layouts and event pins persist locally in `localStorage`.

### TC-18: Sticky Section Jump Bar & Collapsible Panels
- **Steps:** Scroll down across `#charts`, `#comparison`, `#guidance`, and `#financials`; click **`Collapse All`**, then jump to **`Guidance`** from the sticky bar; reload the page.
- **Expected:** Scroll-spy highlights the visible section, jumping auto-expands the target section cleanly (`scroll-mt-28`), and collapse states persist across page reloads.

### TC-19: Peer Matrix New Tabs (`Valuation vs Growth`, `Bull / Base / Bear`, `Thesis & Memo`)
- **Steps:** Switch across **`Valuation vs Growth`** (test presets, median crosshairs, omitted-ticker readout, CSV), **`Bull / Base / Bear`** (switch P/E vs. EV/EBITDA verifying bank exclusion, edit inline overrides, reset, export CSV & PDF), and **`Thesis & Memo`** (set conviction/targets/notes, verify inline badge on `Metrics & Radar`, export Basket CSV & Research Memo PDF).
- **Expected:** Scatter click focuses the peer globally; overrides and thesis persist locally in `localStorage`; all CSV/PDF exports download valid files cleanly.

### TC-20: Cross-Peer Guidance Scorecard & Sector-Specific LLM Prompt Templates
- **Steps:** Switch `#guidance` from **`Peer Cards`** to **`Cross-Peer Scorecard`**, test metric/verdict filters, column sorting, and click a 4Q pill to open `GuidanceTrailDrawer`. Open **`LLM Prompt`**, switch across sector archetypes (including Pharma, FMCG, Auto, Infra), toggle horizon/simple-math/4Q flags, add custom focus text, and reload.
- **Expected:** Scorecard displays accurate reliability metrics and revision arrows; sector template options and flags customize the generated prompt JSON instructions and persist in `equitypeerpace.promptPrefs.v1`.

### TC-21: Screener Financial Statements `Abs` / `YoY %` / `QoQ %` Toggle & CSV Export
- **Steps:** In `#financials`, switch across `Quarters` and `Profit & Loss`, toggle **`Abs` → `YoY %` → `QoQ %`**, inspect margin rows and zero-base values, and click **CSV**.
- **Expected:** Percentage rows show `pp` deltas, zero bases display `NM`, momentum color-codes clearly, and downloaded CSV matches the active table and mode.

### TC-22: Cross-Device Firestore Research & Thesis Sync
- **Steps:** Sign in with Google, edit a thesis note in `Thesis & Memo`, modify a Bull/Base/Bear override in `Bull / Base / Bear`, toggle `Events: On/Off`, save a custom ratio/layout, and change LLM prompt prefs; inspect sync status badges (`Cloud synced` / `Syncing…`) and reload on a second session/device.
- **Expected:** All changes persist immediately to `localStorage` and sync debounced to `/userResearch/{uid}` and `/userResearch/{uid}/theses/{tickerId}` (one-time seeding on first sign-in with zero `JSON.stringify` blobs in Firestore).

### TC-23: Peer Matrix `Relative Ratio` & `Cash & WC` Tabs
- **Steps:** Open **`Relative Ratio`**, switch between `P/E` and `EV/EBITDA`, click Swap A↔B, toggle lookbacks (`1Y`–`All`), and export CSV; then open **`Cash & WC`**, sort table columns, click a row to switch the multi-year trend chart, verify bank/NBFC exclusion, and export CSV.
- **Expected:** Relative Ratio plots `A÷B` with `Median`, `±1σ`, `1.0x`, and Z-score strip; Cash & WC displays accurate FCF/conversion metrics, YoY CCC deltas, bar benchmark, and trend chart with valid CSV downloads.

### TC-24: Global Notes & Buy-Zone Hub (`GlobalNotesHub`)
- **Steps:** Click **Notes** in the Top Bar, click **Add Stock Note**, pick a cached stock, enter thesis text and a Buy Zone above CMP, check **Noted Stocks** / **In Buy Zone** KPIs and Top Bar badge, test `In buy zone` filter & **Export CSV**, then click **Study** and switch to Peer Matrix **`Thesis & Memo`**.
- **Expected:** KPIs and Top Bar emerald badge update live; CSV downloads cleanly; edited notes sync immediately from shared lifted state in `App.tsx` into `Thesis & Memo`.

### TC-25: Mobile Sticky Bottom Bar (`390×844`) & Production Correlation Matrix
- **Steps:** Run `npm run test:e2e`. At `390×844`, confirm `MobileBottomBar` renders `Home | Screener | Notes` on Home/hub views and `Home | Charts | Matrix | Notes` inside an active study with zero horizontal overflow; tap `Notes` inside a study and verify `#peer-matrix-tab-thesis` activates; open **`Correlation Matrix`** in a production build and confirm zero runtime errors.
- **Expected:** Fixed bottom bar switches cleanly without covering footer content; `MobileBottomBar` is hidden on desktop (`>= 768px`); `Correlation Matrix` renders cleanly with `d3-transition` retained.

### TC-26: Guidance Screener Tab (`GuidanceScreenerHub`)
- **Steps:** Click **Screener** in the Top Bar, confirm `GET /api/guidance/screener` populates KPIs (**Guided Stocks**, **Guidance Raised**, **High Hit Rate**, **Raised + High Hit**), toggle filters (`Guidance raised`, `High hit rate`, `Raised + High hit`), and test **Open Study** / **Add to Notes**.
- **Expected:** Rows filter and sort accurately; **Open Study** loads the stock immediately; **Add to Notes** opens `GlobalNotesHub` with that stock pre-selected.

---

## 4. Defect Severity Classification

| Severity | Definition | Release Action |
| :--- | :--- | :--- |
| **Critical / High** | Uncaught JS exception, broken persistence/reload, Firestore rule bypass, NaN in chart/correlation math, missing required feature, clipped labels or horizontal layout overflow | Blocks release — must be fixed and re-verified |
| **Medium** | Visual alignment glitch, weak contrast, incomplete empty state | Fix prior to final verification pass |
| **Low** | Minor copy or spacing polish | Fix opportunistically |
