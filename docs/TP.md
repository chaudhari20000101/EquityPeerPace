# EquityPeerPace — Test Plan (TP)

**Document ID:** EPP-TP-001  
**Version:** 5.5  
**Product:** EquityPeerPace  
**Verification Strategy:** Deterministic Unit Tests (`node:test`) + Static Build/Lint + Headless Browser E2E Verification

---

## 1. Test Objectives & Quality Gates

Every EquityPeerPace release must satisfy four mandatory gates prior to sign-off:
1. **Unit Test Gate (`npm run test:unit`):** 100% pass rate (`398/398` tests across `94` test files / `61` suites) covering Notes Hub bulk actions (`globalNotesBulk.test.ts`), Fundamental Screener strategy presets & zero-match filter diagnostics (`fundamentalScreenerPresets.test.ts`), Shareable URL Deep Links & toggles (`studyUrlParams.test.ts`), Screener/Directory formula-safe CSV exports (`screenerCsvExport.test.ts`), extended Fundamental Screener metrics (`fundamentalScreener.test.ts`), Notes Hub tags/filtering/CSV (`globalNotesHub.test.ts`), financial math, multi-axis radar matrix, custom weights local/Firestore persistence & 8-tab HTML snapshot dark-mode/print parity (`peerRadarMatrix.test.ts`, `htmlSnapshotExport.test.ts`, `firebasePayloads.test.ts`, `firestore.rules.test.ts`), price CSV parsing (`server/priceCsvParser.test.ts`), Screener table & HTML metadata parsing (`server/screenerTableParser.test.ts`), peer list creation builders (`peerListHandlersHelpers.test.ts`), peer matrix row helpers (`peerMatrixRowHelpers.test.ts`), cash conversion helpers (`cashConversionHelpers.test.ts`), timeline zoom helpers (`timelineZoomHelpers.test.ts`), server stock service helpers (`stockServiceHelpers.test.ts`), DB row mappers (`server/db/rowMappers.test.ts`), guidance CRUD builders (`guidanceCrudHelpers.test.ts`), screener table helpers (`screenerTableHelpers.test.ts`), scatter domain & quadrant helpers (`scatterDomainHelpers.test.ts`), peer loader queue/header helpers (`peerLoaderHelpers.test.ts`), external LLM prompt peer selection (`externalLlmPromptHelpers.test.ts`), chart tooltip formatting & polarity (`chartTooltipHelpers.test.ts`), forward valuation row snapping (`guidanceForwardAnchors.test.ts`), admin inbox timestamp/badge helpers (`adminModalUtils.test.ts`), prompt entry normalization (`promptEntryNormalizer.test.ts`), community feedback API client (`communityFeedbackApi.test.ts`), scatter metric extraction (`scatterMetricValue.test.ts`), cached stocks row enrichment (`cachedStocksModel.test.ts`), guidance merge/AI replacement/snapshot restore (`guidanceMerge.test.ts`), external LLM JSON extraction & normalization (`guidancePromptParser.test.ts`), guidance projection & forward valuation (`guidanceProjection.test.ts`), Screener market SSRF validation & directory parsing (`server/screenerMarketDirectory.test.ts`), admin token scrypt hashing & timing-safe comparison (`server/adminTokenHelpers.test.ts`), keyboard roving arrow navigation (`keyboardNav.test.ts`), guidance analytics/reliability/drift/scorecard (`guidanceAnalytics.test.ts`), server guidance response sanitization (`guidanceResponseSanitizer.test.ts`), guidance evaluation (`guidanceEvaluation.test.ts`), valuation multiples (`valuationMultiples.test.ts`), ROE & ROCE multi-year trend analytics (`capitalReturnTrend.test.ts`), guidance metadata/attribution/qualitative range parsing (`guidanceMetaHelpers.test.ts`), valuation table matching/TTM/interpolation/bank helpers (`valuationTableHelpers.test.ts`), shareholding pattern promoter & FII/DII trend analytics (`shareholdingTrend.test.ts`), correlation band styling (`correlationCellStyles.test.ts`), MCP shared pure helpers (`server/mcp/mcpShared.test.ts`), server guidance prompt builder (`server/guidancePromptBuilder.test.ts`), HTTP compression/query helpers (`server/httpHelpers.test.ts`), scenario & research memo PDF exports (`scenarioPdfExport.test.ts`, `researchThesisPdf.test.ts`), peer catalog search & sorting (`peerListCatalogSearch.test.ts`), chart formula AST parser (`chartFormulaParser.test.ts`), forward guidance projection helpers (`guidanceProjectionHelpers.test.ts`), display formatters (`formatters.test.ts`), workspace helpers (`appWorkspaceHelpers.test.ts`), Firebase payload sanitization & clamping (`firebasePayloads.test.ts`), 3Y & 5Y EPS CAGR comparison (`epsCagrComparison.test.ts`), 3Y & 5Y Revenue & PAT CAGR comparison (`fundamentalCagrComparison.test.ts`), v3.7 extracted helper tests (`splitHelpersV37.test.ts`), guidance coercers (`guidanceCoercers.test.ts`), guidance overlay anchors (`guidanceOverlayAnchors.test.ts`), workspace snapshot I/O (`workspaceSnapshotIo.test.ts`), keyboard shortcuts (`keyboardShortcuts.test.ts`), recent studies strip persistence (`recentStudies.test.ts`), historical valuation bands & AST custom formulas, scatter/scenarios/events, relative valuation ratios, cash conversion & working capital efficiency, thesis memo, global notes hub, guidance & fundamental screeners, Screener YoY/QoQ growth, guidance, drift, radar normalization, CSV export, percentile heatmap, D3 correlation math & clustering, scalable 250+ peer group catalog, cached stocks & permissions helpers, market filtering, chart & guidance PDF exports, HTML snapshot, Firebase config resolution, feedback/PII sanitization, database repository, User & Admin Auth RBAC, Screener/price parsers, MCP Server tools/resources/prompts/auth, and Firestore security rules (6 collections).
2. **TypeScript & Production Build Gate (`npm run build`):** Zero compilation or bundling errors and **zero >500 kB chunk warnings** with isolated vendor chunks (`vendor-react`, `vendor-recharts`, `vendor-d3`, `vendor-jspdf`, `vendor-firebase-firestore`, `vendor-firebase-core`, `vendor-lucide`), lazy-loaded `DocumentationModal`, `PeerRadarMatrixView` (`47.66 kB` / `8.50 kB` gzip), `ThesisTagInput` (`4.98 kB` / `1.55 kB` gzip), `GlobalNotesHub` (`66.62 kB` / `11.81 kB` gzip), `FundamentalScreenerView` (`68.92 kB` / `13.25 kB` gzip), `GuidanceSection` (`89.83 kB` / `17.89 kB` gzip), `PeerStudyLauncher` (`130.62 kB` / `22.02 kB` gzip), `htmlSnapshotExport` (`165.89 kB` / `36.47 kB` gzip), CSS `index-*.css` (`131.57 kB` / `18.41 kB` gzip), and main entry chunk **`index-*.js` (`328.41 kB` / `82.99 kB` gzip)** (`2.20s` Vite build across `2971` modules), with **zero non-test `.ts`/`.tsx` files above 300 lines** (`530` non-test source files).
3. **Static Lint Gate (`npm run lint`):** Zero TypeScript errors (`tsc --noEmit`).
4. **Headless Browser Verification (`npm run test:e2e`):** Bounded Playwright suite (`tests/e2e/smoke.mjs`) validating desktop (`1440×900`) and mobile (`390×844`) viewports across Keyboard Shortcuts Help Modal, Home & Quick-Open Recent Studies strip, Guidance & Fundamental Screener tabs (2,591 cached stocks, 11 `aria-sort` headers), Notes Hub, Active Study (`1`–`4` section-jump shortcuts), **EPS CAGR (3Y/5Y) Comparison Pane**, **Revenue & PAT CAGR (3Y/5Y) Comparison Pane**, **Shareholding Pattern Promoter & FII/DII Trend Pane**, **Valuation Percentile Strip**, **TC-33 ROE & ROCE Multi-Year Trend Comparison Pane**, **TC-34 Chart Region ARIA & Radar Modes**, **TC-35 Multi-Axis Peer Radar Matrix**, **TC-36 Shareable Study URL Deep Links & Copy Link**, **TC-37 & TC-38 v5.3/v5.4 URL `tf`/`fair`/`lag` Persistence, Screener Extended Ratios/Ranges, Notes Hub Tags & Filter Chips, Directory Actions & Standalone 8-Tab HTML Snapshot Dark-Mode Toggle + Print CSS**, **TC-39 v5.5 Notes Hub Bulk Actions, Fundamental Screener Strategy Presets (`Value` / `Growth`) & Zero-Match Inline Diagnostic Tips (`minOpm=99`)**, `1Y` / `3Y` / `5Y` timeframe cycle + **`ArrowLeft` / `ArrowRight` roving keyboard navigation**, Thesis sync, Peer Matrix roving tablist, D3 Correlation Matrix, Guidance overview toggles, External LLM Prompt Modal, chart transitions, and Financial Statements `Std | Compact` density toggle with zero uncaught console errors (`TOTAL ERRORS: 0`) and zero horizontal overflow.

---

## 2. Automated Unit Test Matrix (94 Test Files · 398 Tests)

| Suite | Module Covered | Key Test Cases |
| :--- | :--- | :--- |
| **Valuation, Zoom & Base Radar** | `src/utils/valuation.test.ts` | Reporting lag offsets, period-end parsing, rolling TTM P/E, quarterly valuation multiples, `getMetricDerivationNote` (TTM & Valuation only), `getInitialZoomWindowForTimeframe` (13Q→4Q default), linear interpolation vs. actual dots, zoom/pan bounds, Peer Radar normalization, `shouldAdoptSavedChartPanes` (legacy/canonical defaults vs. explicit custom panes) |
| **Focal vs. Peer Avg Radar (5-Axis)** | `src/utils/focalPeerRadar.test.ts` | 5-axis extraction (`OPM %`, `Sales Growth`, `EPS Growth`, `RoCE %`, `ROE %`), focal vs. peer-group average calculation, `0–100` normalization, single-stock & tie guards, YoY 4Q/FY/TTM fallback |
| **Peer Matrix Bulk CSV Export** | `src/utils/peerMatrixCsvExport.test.ts` | `escapeCsvCell` RFC 4180 quoting & formula-injection neutralization (preserving signed numbers), 28-column `generatePeerMatrixCsv` UTF-8 BOM grid, `getPeerMatrixCsvFilename` deterministic naming |
| **Peer Matrix Percentile Heatmap** | `src/utils/peerMatrixHeatmap.test.ts` | `computeMetricPercentiles` mid-rank tie handling, `P/E` direction inversion (`lower = greener`, `positiveOnly`), `ROCE/ROE` blended score, 5-tier style mapping & ordinal labels |
| **D3 Price Correlation Matrix** | `src/utils/priceCorrelationMatrix.test.ts` | `computePearsonCorrelation` (`+1`, `-1`, orthogonal, `< 4` overlap & zero-variance guards), ISO-week Monday key alignment across feed day offsets, `1Y` vs. `ALL` lookbacks, `clustered` & `avg_corr` ordering, band styling |
| **Metric Guides & Keyboard Nav** | `src/utils/metricGuides.test.ts` | 100% `MetricKey` coverage in `METRIC_GUIDES`, category-preserving search filtering, keyboard navigation (`ArrowDown`/`ArrowUp`/`PageDown`/`PageUp`/`Home`/`End`) |
| **Keyboard Shortcuts Engine** | `src/utils/keyboardShortcuts.test.ts` | `1`–`4` study section-jump resolution, `?`/`Shift+/` help key detection, ignoring input/textarea/select/contentEditable/combobox/modifier events, and shortcut catalog integrity (4 tests) |
| **Recent Studies Strip** | `src/utils/recentStudies.test.ts` | Ticker normalization & order-insensitive deduplication, max-8 cap, remove/clear helpers, `localStorage` persistence resilience, and relative timestamp formatting (4 tests) |
| **Shareable Study URL Deep Links (v5.2)** | `src/utils/studyUrlParams.test.ts` | Ticker sanitization (`sanitizeUrlTicker`), deduplicated `tickers`/`tab`/`focal`/`view` parsing guards, Home query reset, default parameter omission, and full `buildShareableStudyUrl` serialization (8 tests) |
| **EPS CAGR Comparison (3Y vs. 5Y)** | `src/utils/epsCagrComparison.test.ts` | 3Y/5Y EPS CAGR computation, acceleration delta, basket median calculation, omitted-ticker handling, sorting modes, and RFC 4180 CSV export (4 tests) |
| **Revenue & PAT CAGR Comparison (3Y vs. 5Y)** | `src/utils/fundamentalCagrComparison.test.ts` | Metric labels, 3Y/5Y Revenue CAGR (including bank `Interest Earned`), TTM skip, median calculation, non-positive base PAT handling, desc sorting nulls-last, and CSV formula-injection escaping (4 tests) |
| **Split Helpers (v3.7)** | `src/utils/splitHelpersV37.test.ts` | Unit checks covering extracted `scorecardStyles.ts` badge/verdict styling and `guidancePdf/pdfFormatHelpers.ts` formatting utilities (4 tests) |
| **Shareholding Pattern Trend (v4.0)** | `src/utils/shareholdingTrend.test.ts` | Quarterly promoter/FII/DII/public extraction, `FII + DII` totals, 1Q/4Q `pp` deltas, empty-data guards, peer alignment, and formula-safe CSV export (5 tests) |
| **ROE & ROCE Multi-Year Trend (v4.1)** | `src/utils/capitalReturnTrend.test.ts` | Annual ROCE/ROE extraction, TTM skip, `topRatios` fallback, 1Y pp deltas, 3Y/5Y averages, spread, medians, peer trend alignment, empty data, and formula-safe CSV export (5 tests) |
| **Guidance Meta Helpers (v4.1)** | `src/utils/guidanceMetaHelpers.test.ts` | Speaker attribution parsing, H1/H2 fiscal period normalization, range clamping, qualitative phrase parsing, and chronological revision direction classification (5 tests) |
| **Valuation Table Helpers (v4.1)** | `src/utils/valuationTableHelpers.test.ts` | Exact vs. prefix row matching, rolling TTM step series, binary lookup/linear interpolation, valuation step metric checks, bank detection, and latest borrowings extraction (3 tests) |
| **Guidance Evaluation & Valuation Multiples (v4.2)** | `src/utils/guidanceEvaluation.test.ts`, `src/utils/valuationMultiples.test.ts` | Direction-aware verdict evaluation, derived target checks, and forward/trailing valuation multiple helpers (10 tests) |
| **Keyboard Roving Arrow Nav (v4.3)** | `src/utils/keyboardNav.test.ts` | ArrowLeft/ArrowRight wrapping, Home/End jumps, empty list guards, non-arrow key pass-through, and negative index recovery (2 tests) |
| **Guidance Analytics & Scorecard (v4.3)** | `src/utils/guidanceAnalytics.test.ts` | Reliability heatmap tiers, lower-is-better Gross NPA handling, drift series bias direction, and cross-peer scorecard rows (3 tests) |
| **Guidance Response Sanitizer (v4.3)** | `server/guidanceResponseSanitizer.test.ts` | Driver sanitization, unsafe URL filtering, speaker role parsing, half-year normalization, qualitative phrase parsing, and revision direction (2 tests) |
| **Guidance Projection & Forward Valuation (v4.4)** | `src/utils/guidanceProjection.test.ts` | Growth-% sales/OPM/PAT/EPS cascading, explicit EBITDA override, max 3-year horizon cap, revision direction precedence, forward P/E & EV/EBITDA summary, and `resolveProjectedNetProfitAndEps` edge guards (8 tests) |
| **Screener Market Directory & SSRF (v4.4)** | `server/screenerMarketDirectory.test.ts` | Relative/HTTPS `/market/` validation, page param precedence, SSRF rejections (HTTP, external hosts, userinfo, traversal, invalid pages), number parsing, and HTML table deduplication (7 tests) |
| **Admin Token Helpers (v4.4)** | `server/adminTokenHelpers.test.ts` | Timing-safe string comparison, scrypt passcode hashing/verification, and malformed hash rejection (3 tests) |
| **Cached Stocks Model (v4.5)** | `src/utils/cachedStocksModel.test.ts` | Quarter label timestamp parsing, latest quarter label fallback, saved/public peer list ID deduplication, case-insensitive industry merge, and Screener `basicIndustry` fallback (4 tests) |
| **Guidance Merge & Snapshot Restore (v4.5)** | `src/utils/guidanceMerge.test.ts` | Non-destructive revision/driver/URL merging, `replaceAiGuidancePreservingManual` archiving with `manual`/`document` preservation, and `restoreAiGuidanceSnapshot` horizon sync (5 tests) |
| **Guidance Prompt JSON Parser (v4.5)** | `src/utils/guidancePromptParser.test.ts` | BOM-tolerant direct/fenced/brace JSON extraction, template placeholder URL detection, safe URL source deduplication, driver source-ref normalization, and single-company object guards (8 tests) |
| **Prompt Entry Normalizer (v4.6)** | `src/utils/promptEntryNormalizer.test.ts` | Half-year H1/H2 mapping to estimated quarterly entries, qualitative phrase parsing, revision-derived range fallback, verified vs. analyst citation counting, and driver ID filtering (2 tests) |
| **Community Feedback API Client (v4.6)** | `src/utils/communityFeedbackApi.test.ts` | Category confirmation formatting, submission success/error propagation, 401 `requiresLogin` handling, and encoded roadmap upvote requests (5 tests) |
| **Scatter Metric Value (v4.6)** | `src/utils/scatterMetricValue.test.ts` | TTM multiples, return ratios, outlier P/E fallback to CMP/EPS, 3Y Sales/PAT CAGRs, and forward growth % / `absolute_cr` guidance fallback (2 tests) |
| **External LLM Prompt Helpers (v4.7)** | `src/utils/externalLlmPromptHelpers.test.ts` | Guided-state detection, next-unguided peer selection in single vs. batch scope, and auto-advance ticker resolution (3 tests) |
| **Chart Tooltip Helpers (v4.7)** | `src/utils/chartTooltipHelpers.test.ts` | Fair-comparison & unit tooltip formatting, dark/light verdict colors and labels, lower-is-better polarity flipping, and backup price source labels (4 tests) |
| **Guidance Forward Anchors (v4.7)** | `src/utils/guidanceForwardAnchors.test.ts` | Nearest weekly row index snapping within the 16-day tolerance window and empty/out-of-range guards (2 tests) |
| **Admin Modal Utils (v4.7)** | `src/utils/adminModalUtils.test.ts` | Safe ISO timestamp formatting and distinct Tailwind badge classes per feedback category (2 tests) |
| **Stock Service Helpers (v4.8)** | `server/stockServiceHelpers.test.ts` | Refetch cooldown bounds, price source labels, stored peer payload notes, and preserved-price fallback payload when feeds fail (4 tests) |
| **DB Row Mappers (v4.8)** | `server/db/rowMappers.test.ts` | Stock JSON mapping defaults, malformed peer list tickers recovery, corrupted guidance snapshot guard, and invalid feedback enum normalization (4 tests) |
| **Guidance CRUD Helpers (v4.8)** | `src/utils/guidanceCrudHelpers.test.ts` | Manual entry/driver builders, revision append direction recomputation, document origin preservation, and incoming document tagging (3 tests) |
| **Screener Table Helpers (v4.8)** | `src/components/screener/screenerTableHelpers.ts` (`src/utils/screenerTableHelpers.test.ts`) | Direction arrow mapping, industrial/bank P&L row alias matching, and mid/spread projected cell formatting (3 tests) |
| **Scatter Domain Helpers (v4.8)** | `src/utils/scatterDomainHelpers.test.ts` | Axis value rounding, empty/clamped domain padding, and quadrant polarity labels & tone classes (3 tests) |
| **Peer Loader Helpers (v4.8)** | `src/utils/peerLoaderHelpers.test.ts` | Initial queue/progress state, conditional auth header construction, and 5-ticker failed summary truncation (2 tests) |
| **Price CSV Parser (v4.9)** | `server/priceCsvParser.test.ts` | Yahoo `Adj Close` preference, quoted commas & NSE dates, headerless rows, and empty/single-week rejection (4 tests) |
| **Screener Table & Meta Parser (v4.9)** | `server/screenerTableParser.test.ts` | Ticker sanitization, currency/minus parsing, month-end dates, nested row exclusion, top ratios, and consolidated metadata detection (4 tests) |
| **Peer List Handler Helpers (v4.9)** | `src/utils/peerListHandlersHelpers.test.ts` | Empty guards, ticker deduplication, field truncation, and guest/cloud/admin owner metadata tagging (3 tests) |
| **Peer Matrix Row Helpers (v4.9)** | `src/utils/peerMatrixRowHelpers.test.ts` | Direction symbols, management style tones, guided sales range formatting, and ROCE/ROE & forward multiple tooltips (3 tests) |
| **Cash Conversion Helpers (v4.9)** | `src/utils/cashConversionHelpers.test.ts` | Percent/days formatting, threshold tones, null-last sorting in both directions, bank exclusion, and bar clamping (3 tests) |
| **Timeline Zoom Helpers (v4.9)** | `src/utils/timelineZoomHelpers.test.ts` | Last historical slot lookup, historical-only sparkline SVG path, drag clamping to `MIN_ZOOM_SPAN`, and keyboard handle navigation (3 tests) |
| **Correlation Band Styles (v4.0)** | `src/utils/correlationCellStyles.test.ts` | Legend spectrum ordering, band classification across all correlation ranges, and diagonal/missing/signed value formatting (3 tests) |
| **MCP Shared Helpers (v4.0)** | `server/mcp/mcpShared.test.ts` | Payload wrappers (`okJson`/`errText`), write-access RBAC guard, ticker deduplication, downsampling, recent quarter extraction, canonical `VALID_METRIC_KEY_SET`, and safe doc path traversal guard (7 tests) |
| **Guidance Prompt Builder (v4.0)** | `server/guidancePromptBuilder.test.ts` | Company/ticker/baseline prompt embedding, half-year rule, metric enumeration, JSON wrapper rule, and empty baseline fallback (2 tests) |
| **Display Formatters** | `src/utils/formatters.test.ts` | INR, Crores, percentage, valuation multiple, ISO date formatting, and light/dark chart palette wrap helpers |
| **Workspace Derived Helpers** | `src/utils/appWorkspaceHelpers.test.ts` | Ticker list parsing, peer ordering, last-4 dated quarter selection, latest FY label detection, and historical vs. forward period checks |
| **Firebase Payload Sanitization** | `src/lib/firebasePayloads.test.ts` | Firestore document ID & ticker ID sanitization, chart settings and peer list payloads, research state clamping & thesis hydration via `firebaseResearchPayloads`, and Timestamp conversion |
| **Guidance Coercers (Server)** | `server/guidanceCoercers.test.ts` | Coercion & validation helpers extracted from `server/guidanceService.ts` for dates, numeric ranges, origins, and metrics (4 tests) |
| **Guidance Overlay Anchors** | `src/utils/guidanceOverlayAnchors.test.ts` | Anchor resolution and weekly slot alignment helpers extracted from `guidanceChartOverlays.ts` (2 tests) |
| **Workspace Snapshot I/O** | `src/utils/workspaceSnapshotIo.test.ts` | Portable snapshot serialization/deserialization and legacy fallback helpers extracted from `localWorkspaceDb.ts` (3 tests) |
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
| **Notes Hub Bulk Actions (v5.5)** | `src/utils/globalNotesBulk.test.ts` | Row/select-all selection toggling, pruning missing tickers, normalized bulk add/remove tag with 8-tag cap, and unique tag collection across selected rows (3 tests) |
| **Guidance Screener** | `src/utils/guidanceScreener.test.ts` | `isGuidanceRaised` and `isHighHitRate` thresholds (`>= 75%` across `>= 2` evaluated periods), summary KPI counts, filter chips (`raised`, `high_hit`, `raised_and_high`, `conservative`, `lowered`), search, and sorting |
| **Fundamental Screener** | `src/utils/fundamentalScreener.test.ts` | Summary stock extraction from `cachedPeersByTicker`, guidance/note flags, filter chips (`has_guidance`, `high_roce`, `low_pe`, `large_cap`, `in_notes`), industry dropdown counts, custom numeric range filters (`minRoce`, `minRoe`, `maxPe`, `minMcapCr`, null/negative P/E exclusion), `parseOptionalFilterNumber`, `countActiveCustomFilters`, multi-select custom basket helpers, null-last sorting, search, and 50-row pagination clamping |
| **Screener Strategy Presets & Zero-Match Tips (v5.5)** | `src/utils/fundamentalScreenerPresets.test.ts` | `matchesStrategyPreset` matching for `Value`/`Quality`/`Growth`/`Dividend` presets and `diagnoseZeroMatchFilters` identifying blocking range/industry/filter/search constraints with `summary_gap` flagging (3 tests) |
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

### TC-21: Screener Financial Statements `Abs` / `YoY %` / `QoQ %`, `Std` / `Compact` Toggle & CSV Export
- **Steps:** In `#financials`, switch across `Quarters` and `Profit & Loss`, toggle **`Abs` → `YoY %` → `QoQ %`**, toggle **`Std` ↔ `Compact`** (`screener-density-compact-btn` / `screener-density-comfortable-btn`), inspect margin rows and zero-base values, and click **CSV**.
- **Expected:** Percentage rows show `pp` deltas, zero bases display `NM`, momentum color-codes clearly, `table[data-density]` and `aria-pressed` reflect the active density (persisted in `equitypeerpace.statementDensity.v1`), and downloaded CSV matches the active table and mode.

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

### TC-27: Quick-Open Recent Studies Strip (`RecentStudiesStrip`)
- **Steps:** Open a peer study, return to **Home** via the Top Bar **Home** button, confirm `[data-testid="recent-studies-strip"]` displays the opened study with ticker chips, list label, and relative timestamp; click `[data-testid="recent-study-open-0"]` to reopen, then test individual remove and **Clear** controls.
- **Expected:** Returning to **Home** shows the deduplicated study strip (up to 8 entries, persisted in `equitypeerpace.recentStudies.v1`); clicking a card reopens that study in 1 click; removing an item or clicking **Clear** updates `localStorage` cleanly.

### TC-28: Side-by-Side 3Y & 5Y EPS CAGR Comparison Pane
- **Steps:** Inside an active study (`#charts`), verify the **`EPS CAGR (3Y/5Y)`** jump pill (`[data-testid="jump-eps-cagr-btn"]`) is visible, scroll to `[data-testid="eps-cagr-comparison-pane"]`, inspect median badges (`eps-cagr-median-3y`, `eps-cagr-median-5y`), click the **5Y CAGR ↓** sort toggle (`[data-testid="eps-cagr-sort-cagr5y_desc"]`), click a peer bar/row to focus that company, test minimize/expand, and export CSV.
- **Expected:** Grouped 3Y and 5Y EPS CAGR bars render with accurate basket medians and omitted notes, clicking **5Y CAGR ↓** sets `aria-pressed="true"` and reorders peers, clicking a peer updates `focalTicker`, and CSV downloads cleanly.

### TC-29: Side-by-Side 3Y & 5Y Revenue & PAT CAGR Comparison Pane
- **Steps:** Inside an active study (`#charts`), verify the **`Rev / PAT (3Y/5Y)`** jump pill (`[data-testid="jump-rev-pat-cagr-btn"]`) is visible, scroll to `[data-testid="rev-pat-cagr-comparison-pane"]`, inspect median badges (`rev-pat-cagr-median-3y`, `rev-pat-cagr-median-5y`), toggle to **PAT** (`[data-testid="rev-pat-cagr-metric-pat"]`), click **5Y CAGR ↓** (`[data-testid="rev-pat-cagr-sort-cagr5y_desc"]`), click a peer bar/row to focus that company, test minimize/expand, and export CSV.
- **Expected:** Grouped 3Y and 5Y Revenue/PAT CAGR bars render with accurate basket medians (supporting bank `Interest Earned` and skipping `TTM`/non-positive base years), toggling **PAT** and **5Y CAGR ↓** sets `aria-pressed="true"` and updates rows, clicking a peer updates `focalTicker`, and formula-safe CSV downloads cleanly.

### TC-30: Valuation Percentile Strip in Peer Matrix Header
- **Steps:** Open a multi-peer study (`>= 2` peers) and inspect `#comparison` directly above `PeerMatrixTabs`. Verify `[data-testid="valuation-percentile-strip"]` displays `[data-testid="valuation-percentile-focal-ticker"]` and percentile chips (`[data-testid^="val-pct-chip-"]`). Click `[data-testid="val-pct-chip-stockPE"]`.
- **Expected:** Strip displays focal ticker vs. peer count with accurate ordinal percentile ranks and tier descriptors (`Cheap`/`Rich`/`Strong`/`Lagging`/`Mid`); clicking the `P/E` chip activates `#peer-matrix-tab-relative` (`aria-selected="true"`).

### TC-31: Lazy-Loaded Peer Matrix Tabs & Vendor Bundle Splitting (v3.9)
- **Steps:** Trigger the lazy-loaded `Relative Ratio` tab via the P/E percentile chip inside a multi-peer study and run `npm run build`.
- **Expected:** `[data-testid="relative-valuation-panel"]` resolves cleanly with `[data-testid="rel-val-metric-val_q_pe"]` reporting `aria-pressed="true"` and zero console/page errors; Vite emits isolated vendor chunks (`vendor-recharts`, `vendor-d3`, `vendor-jspdf`, `vendor-firebase-firestore`, `vendor-firebase-core`, `vendor-lucide`) with zero >500 kB chunk warnings.

### TC-32: Shareholding Pattern Promoter & FII/DII Trend Pane (v4.0)
- **Steps:** Inside an active study (`#charts`), verify the **`Shareholding`** jump pill (`[data-testid="jump-shareholding-btn"]`) is visible, scroll to `[data-testid="shareholding-trend-pane"]`, switch to **Composition** (`[data-testid="shareholding-mode-composition"]`), switch back to **Peer Trend** (`[data-testid="shareholding-mode-trend"]`), click **FIIs** (`[data-testid="shareholding-cat-fii"]`), and verify mobile (`390×844`) layout has zero horizontal overflow.
- **Expected:** Quarterly ownership lines/stacked composition render with 1Q and 4Q (YoY) `pp` deltas, toggles report `aria-pressed="true"`, summary table exposes `sr-only` caption and `scope="col"` headers, formula-safe CSV downloads cleanly, and zero console/layout errors occur.

### TC-33: ROE & ROCE Multi-Year Trend Comparison Pane (v4.1)
- **Steps:** Inside an active study (`#charts`), verify `[data-testid="jump-capital-return-btn"]` is visible, inspect `[data-testid="capital-return-trend-pane"]`, verify ROCE and ROE median badges (`capital-return-median-roce`, `capital-return-median-roe`), toggle **ROCE vs ROE** (`[data-testid="capital-return-mode-compare"]`) and **ROE** (`[data-testid="capital-return-metric-roe"]`).
- **Expected:** Multi-year annual ROCE/ROE trends and grouped comparisons render cleanly with accurate medians, toggles report `aria-pressed="true"`, and zero console or layout errors occur.

### TC-34: Chart Region ARIA, Radar Modes, Timeframe Perf & Arrow Navigation (v4.2–v4.4)
- **Steps:** Inspect `[data-testid="pane-chart-surface-0"]` for `role="region"` and descriptive `aria-label`; verify Peer Radar `All Peers` / `Focal` mode toggles; cycle `1Y` → `3Y` → `5Y` inside `Chart timeframe` and press `ArrowLeft` / `ArrowRight` with focus on `5Y`.
- **Expected:** Empty Recharts `<g>` nodes and unnecessary per-point dot callbacks are eliminated (`65,517 → ~6,378` DOM nodes via `IntersectionObserver` lazy-mounting, memoized pane cards, and `tickersWithActualDots`/`tickersWithGuidMarkers` dot skipping); `1Y`/`3Y`/`5Y` clicks and `ArrowLeft` (`3Y`) / `ArrowRight` (`5Y`) roving selection complete cleanly with `aria-pressed="true"` and `TOTAL ERRORS: 0`.

### TC-35: Multi-Axis Peer Radar Matrix, Custom Weights Reload Persistence, PDF & Snapshot Parity (v5.0–v5.1)
- **Steps:** Activate `#peer-matrix-tab-radar-matrix`, confirm `[data-testid="radar-matrix-grid"]`, `[data-testid="radar-matrix-table-card"]`, `[data-testid="radar-matrix-weights-bar"]`, and `[data-testid="export-radar-matrix-pdf-btn"]`; apply `[data-testid="radar-weight-preset-value_bias"]`, open `[data-testid="radar-weight-sliders-toggle"]`, click `[data-testid="radar-weight-reset-btn"]`, switch to **7 Sub-Metrics** & **Overlay**; then select `[data-testid="radar-weight-preset-quality_moat"]`, verify `equitypeerpace.radarWeights.v1` in `localStorage`, reload the page, reopen the study via `[data-testid="recent-study-open-0"]`, verify `RoCE 40%` persists cleanly, and audit `390×844` mobile overflow and touch-target heights.
- **Expected:** Custom pillar presets and sliders recalculate weighted composite scores across rated pillars only (zero unrated penalty), custom weights persist across full reloads (`localStorage`) and signed-in cloud sessions (`/userResearch/{uid}`), `Export PDF` downloads a landscape A4 scorecard, `Share HTML` embeds both the `radarMatrix` summary table and `#radar-matrix-weights-note`, and desktop + mobile render with zero overflow and `TOTAL ERRORS: 0`.

### TC-36: Shareable Study URL Deep Links & Copy Link (v5.2)
- **Steps:** Load a peer study (`TRENT`, `V2RETAIL`, `VMART`, `STYLEBAAZA`), switch to `#peer-matrix-tab-radar-matrix`, select `V2RETAIL`, verify `window.location.search` updates live (`tickers=...&tab=radar_matrix&focal=V2RETAIL`), click `[data-testid="copy-study-link-btn"]`; then open `/?tickers=TRENT,V2RETAIL,VMART,STYLEBAAZA&tab=radar_matrix&focal=V2RETAIL` directly in a fresh browser page, click **Home** (`topbar-home-btn`) to verify URL query params clear, and open `/?view=notes` directly.
- **Expected:** URL syncs live without reload, **Copy Link** reports `Copied` feedback, deep-linked study URLs bypass `PeerStudyLauncher` and restore exact peers, `radar_matrix` tab, and focal ticker (`V2RETAIL`), **Home** clears URL parameters back to `/`, and `?view=notes` opens `GlobalNotesHub` directly with zero console errors.

### TC-39: Notes Hub Bulk Actions, Screener Strategy Presets & Zero-Match Diagnostic Tips (v5.5)
- **Steps:** In **Fundamental Screener**, click the **Value** preset chip (`[data-testid="fund-screener-preset-value"]`), verify `aria-pressed="true"` and filtered results, then fill `fund-screener-min-opm` with `99` to trigger `[data-testid="fund-screener-zero-tips"]` and click `[data-testid="fund-screener-tip-remove-range-minOpm"]`. In **Global Notes Hub**, select all visible rows (`notes-hub-select-all`), add tag `BulkTest` via `notes-hub-bulk-tag-input` + `notes-hub-bulk-add-tag-btn`, set conviction to `High` (`notes-hub-bulk-conviction`), remove `BulkTest` (`notes-hub-bulk-remove-tag`), and deselect.
- **Expected:** Presets apply immediately with accurate `aria-pressed` states, zero-match tips identify blocking constraints including `Statement metric` flags and recover cleanly via single-constraint **Remove**, and bulk bar mutates tags/conviction across selected rows with live feedback banners and zero console/mobile-touch-target errors (`TOTAL ERRORS: 0`).

---

## 4. Defect Severity Classification

| Severity | Definition | Release Action |
| :--- | :--- | :--- |
| **Critical / High** | Uncaught JS exception, broken persistence/reload, Firestore rule bypass, NaN in chart/correlation math, missing required feature, clipped labels or horizontal layout overflow | Blocks release — must be fixed and re-verified |
| **Medium** | Visual alignment glitch, weak contrast, incomplete empty state | Fix prior to final verification pass |
| **Low** | Minor copy or spacing polish | Fix opportunistically |
