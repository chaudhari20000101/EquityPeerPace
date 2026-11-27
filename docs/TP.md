# EquityPeerPace — Test Plan (TP)

**Document ID:** EPP-TP-001  
**Version:** 1.4  
**Product:** EquityPeerPace  
**Verification Strategy:** Deterministic Unit Tests (`node:test`) + Static Build/Lint + Headless Browser E2E Verification

---

## 1. Test Objectives & Quality Gates

Every EquityPeerPace release must satisfy four mandatory gates prior to sign-off:
1. **Unit Test Gate (`node --import tsx --test`):** 100% pass rate across all pure financial, guidance, drift, radar normalization, metric guide/keyboard navigation, PDF export, HTML snapshot, server parser, and workspace persistence test suites.
2. **TypeScript & Production Build Gate (`npm run build`):** Zero compilation or bundling errors.
3. **Static Lint Gate (`npm run lint`):** Zero TypeScript/ESLint errors or unresolved symbols (`tsc --noEmit`).
4. **Headless Browser Verification (Playwright):** Live end-to-end validation across desktop (`1440×900`) and mobile (`390×844`) viewports with zero uncaught console errors and zero horizontal overflow.

---

## 2. Automated Unit Test Matrix

| Suite | Module Covered | Key Test Cases |
| :--- | :--- | :--- |
| **Valuation, Zoom & Radar** | `src/utils/valuation.test.ts` | Reporting lag offsets, period-end parsing, rolling TTM P/E, quarterly valuation multiples (yearly valuation items excluded), **`getMetricDerivationNote`** (TTM & Valuation only), **`getInitialZoomWindowForTimeframe`** (last 13Q → next 4Q default), aligned chart panes, zoom window clamping, **Peer Radar 0–100 min-max normalization**, single-stock neutral `50` fallback, equal-value tie guard, missing metric null safety |
| **Metric Guides & Keyboard Nav** | `src/utils/metricGuides.test.ts` | 100% `MetricKey` coverage in `METRIC_GUIDES` (`what`, `peerCheck`, `direction`), `filterMetricCategories` label/shortLabel/category filtering & empty-group pruning, `getNextMetricOptionKey` navigation (`ArrowDown`, `ArrowUp`, wrap-around, `PageDown`, `PageUp`, `Home`, `End`) |
| **Vector PDF Export & Default Panes** | `src/utils/pdfChartExport.test.ts` | `DEFAULT_CHART_METRIC_KEYS` exact 24-pane order, `buildDefaultChartPanes` sector adaptation (Retail 22 panes, Bank with Gross/Net NPA, Mixed 24 panes), `reconcileChartPanesForAvailable` (no duplicate `stock_price`), `sanitizePdfText`, `getPdfExportFilename`, `buildChartsPdfDocument` multi-page `%PDF-` vector generation with applied filters & guidance overlays |
| **Guidance, Heatmap & Drift** | `src/utils/guidance.test.ts` | Qualitative phrase parsing, revision direction classification, **10-metric Screener lookups & chart pane mappings** (`sales`, `opm`, `ebitda`, `net_profit`, `eps`, `capex`, `borrowings`, `gross_npa`, `net_npa`, `inventory_days`), **direction-aware Promise-vs-Delivery verdicts & drift bias** (inverted for lower-is-better metrics), **dynamic heatmap & drift `activeMetrics` rows**, **H1/H2 ending-quarter normalization**, **Direct vs. Estimated basis + `derivationBasis`**, **structured `speakerName`/`speakerDesignation` parsing & `quarterly_report`/`annual_report` sources**, **`mergeManagementGuidance` non-destructive merge & revision deduplication**, zero-midpoint guard, legacy `peerpace:guidance:v2` / `peerlens:guidance:v2` → `equitypeerpace:guidance:v2` migration |
| **Workspace Persistence** | `src/utils/localWorkspaceDb.test.ts` | `createWorkspaceExportJson` round-trip serialization, `parseWorkspaceImportJson` valid multi-peer + guidance import (including legacy `app: "PeerPace"` compatibility), rejection of invalid JSON / malformed peer payloads / empty snapshots, relative timestamp formatting |
| **Read-Only HTML Snapshot** | `src/utils/htmlSnapshotExport.test.ts` | `buildReadOnlySnapshotPayload` fidelity across panes, derivation notes, Radar, Guidance Drift & projected P&L; `getSnapshotExportFilename`; `sanitizeHttpUrl` (`http:`/`https:`-only); `serializeJsonForScriptTag` (`</script>` / `<!--` escaping); zero-CDN, zero-API, zero-mutation HTML invariants |
| **Price & Screener Parsers** | `server/yahooFinance.test.ts`, `server/screenerParser.test.ts` | Yahoo Finance / backup weekly grid alignment, historical price parsing, 1st-level Screener HTML table extraction |

---

## 3. Functional & Integration Test Cases

### TC-01: EquityPeerPace Rebranding Verification
- **Steps:** Load app root (`/`), inspect `<title>`, Top Bar wordmark, footer text, exported filenames (`equitypeerpace-workspace-*.json`, `equitypeerpace-guidance-*.json`, `equitypeerpace-snapshot-*.html`).
- **Expected:** All user-facing surfaces display **EquityPeerPace**; zero stale `PeerPace` or `PeerLens` labels visible in the UI.

### TC-02: Zero-Database Local Persistence (IndexedDB Auto-Hydration & Refresh Overwrite)
- **Steps:**
  1. Load default peer basket and confirm `Saved locally (N stocks)` appears in the toolbar.
  2. Monitor network requests for `/api/peer` and reload the page (`F5`).
  3. Confirm stocks hydrate directly from IndexedDB with zero `/api/peer` calls triggered on reload.
  4. Click **Refresh** and confirm `/api/peer` requests fire with `refresh: true` and update the local saved timestamp.
- **Expected:** Instant reload from IndexedDB; explicit Refresh overwrites local cache cleanly.

### TC-03: Portable Workspace Save / Load JSON Round-Trip
- **Steps:**
  1. Click **Save JSON** and verify a valid `.json` file downloads containing `app: "EquityPeerPace"`, `activeTickers`, `peers`, and `guidanceByTicker`.
  2. Click **Clear All** to empty the basket.
  3. Click **Load JSON** and select the downloaded snapshot.
  4. Repeat **Load JSON** with a malformed JSON file (`{"bad": true}`).
- **Expected:** Valid snapshot restores peers, charts, and guidance immediately into IndexedDB; malformed file surfaces a clear inline error alert without clearing active state.

### TC-04: Guidance Drift Trend Chart & Metric Toggles
- **Steps:**
  1. Navigate to `#guidance` and ensure quarterly guidance entries exist for the last 4 reported quarters across `Sales`, `OPM %`, `Net Profit`, and `EPS`.
  2. Confirm the **Guidance Drift Trend** chart renders with a `0%` dashed baseline and 4 plotted metric curves.
  3. Toggle off `OPM %` and `EPS` via the metric toggle buttons; attempt to toggle off the last remaining active metric.
- **Expected:** Disabled lines disappear immediately from the chart; at least one metric remains active; tooltip reports Guided Midpoint, Reported Actual, and signed `%` drift accurately.

### TC-05: Peer Comparison Matrix Side-by-Side Radar Chart
- **Steps:**
  1. Navigate to `#comparison` at `1440×900` desktop viewport.
  2. Verify the comparison table (`lg:col-span-7`) and **Peer Strength Radar** (`lg:col-span-5`) sit side-by-side horizontally.
  3. Click a stock in the Radar legend and confirm row highlighting updates in sync.
  4. Resize to `390×844` mobile viewport and verify vertical stacking with zero page-level horizontal scroll.
- **Expected:** Clean 4-axis (`Rev Growth`, `OPM %`, `NPM %`, `EPS Growth`) radar chart with `0–100` peer-relative scaling and accurate raw `%` tooltips.

### TC-06: In-App Documentation Viewer Modal
- **Steps:**
  1. Click **Docs** in the Top Bar.
  2. Switch through all five tabs: **RS**, **FS**, **DS**, **UM**, **TP**.
  3. Enter a search query (e.g., `"IndexedDB"`) and verify section filtering/highlighting works.
  4. Test **Copy Markdown**, **Download `.md`**, and press `Escape` to close.
- **Expected:** All five `/docs/*.md` specifications render cleanly with headings, tables, lists, and code blocks; modal closes smoothly on `Escape` or backdrop click.

### TC-07: Sector-Adaptive 24-Metric Default Stack, Quick-Jump Strip & Reset Defaults
- **Steps:**
  1. Load default non-bank retail basket at `1440×900` and inspect `#charts`.
  2. Verify all 22 applicable default panes load in exact order across Stock Price, Quarterly Results, Balance Sheet, Cash Flows, Ratios (`Inventory Days`), Shareholding Pattern, and Quarterly Valuation (omitting bank-only `Gross NPA %` and `Net NPA %` with zero duplicate `Stock Price` panes).
  3. Switch to a banking stock and verify `Gross NPA %` / `Net NPA %` appear automatically while non-bank-only panes (`CWIP`, `Inventory Days`, `Quarterly EV/EBITDA`) are omitted cleanly.
  4. Remove or change a pane, confirm **Reset Defaults** appears, and click it to restore the basket's default panes.
- **Expected:** Sector-adaptive default stack renders accurately with matching numbered quick-jump buttons and clean 1-click reset.

### TC-08: Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`)
- **Steps:**
  1. Click **Share HTML** in the toolbar and save the downloaded `equitypeerpace-snapshot-*.html` file.
  2. Open the saved `.html` file directly via `file://` in a browser with network request and console error monitoring enabled.
  3. Hover over Chart Pane 1 to verify synchronized cross-pane vertical crosshairs and floating tooltips.
  4. Toggle **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, `1Y` timeframe, zoom sliders, Peer Matrix row focus, Peer Strength Radar, Guidance Drift metric toggles, read-only Revision Trail drawer (`Escape` close), and Financial Statement tabs.
  5. Audit the rendered DOM at both `1440×900` and `390×844`.
- **Expected:** `0` external network requests, `0` console/page errors, `0px` horizontal overflow on desktop and mobile, all active SVG panes + inline derivation notes + 4-axis Radar + 4Q Heatmap/Drift + Financial tables interactive, and strict absence of all mutation, fetching, data-entry, and import/export controls.

### TC-09: Searchable Metric Selector, Hover Guide Popups & Keyboard Navigation
- **Steps:**
  1. Open any chart pane's metric selector dropdown and verify category headings with indented `<optgroup>`-style metric rows and zero yearly valuation items.
  2. Type a query (e.g., `"inventory"`) in the search filter and use `ArrowDown`, `ArrowUp`, `PageDown`, `PageUp`, `Home`, `End`, and `Enter` to highlight and select a metric.
  3. Hover or keyboard-focus items and verify the **Metric Guide Popup** displays **What**, **Peer check**, and **Direction**; click the selected metric's **`(i)`** button to inspect the same guide.
  4. Press `Escape` and confirm the dropdown closes and returns focus to the trigger button.
- **Expected:** Smooth keyboard-driven filtering and selection, properly indented options, complete guide popups on hover/focus and `(i)`, and no yearly valuation metrics present.

### TC-10: Derived Metric Explanation Banners & 13Q→4Q Default Zoom Window
- **Steps:**
  1. Inspect a derived pane (e.g., `Quarterly P/E`, `TTM Sales`) alongside a direct Screener pane (e.g., `Quarterly Sales`) and `Stock Price`.
  2. Verify the inline **"How it's derived"** banner appears only on derived TTM and Valuation panes (not on `Stock Price` or direct Screener rows).
  3. Load a basket with multi-year forward guidance extending beyond 4 quarters and check the Timeline Zoom Bar initial selection.
- **Expected:** Formula banners accurately reflect reporting lag on derived panes only; default zoom selects the last 13 quarters through next 4 quarters while allowing drag/Reset/`5Y` expansion across the full track.

### TC-11: High-Resolution Vector PDF Chart Export (`Export PDF`)
- **Steps:**
  1. Apply custom filters (e.g., `Fair Comparison (0% Indexed)` or `Multi Y-Axis`, hide 1 peer, adjust zoom window, enable Guidance Overlays).
  2. Click **Export PDF** (`data-testid="export-charts-pdf-btn"`) in the charts header.
  3. Open the downloaded `EquityPeerPace_Charts_<TICKERS>_<YYYY-MM-DD>.pdf` in a PDF viewer and zoom to 400%.
- **Expected:** Crisp vector lines and text at 400% zoom, multi-page A4 landscape layout (2 panes/page), Page 1 executive filter & peer legend summary, derivation notes on derived panes, latest peer values, and accurate guidance bands/verdict markers matching the live UI without triggering `window.open`.

### TC-12: Light / Dark Theme Toggle
- **Steps:**
  1. Click the **Dark / Light** toggle in Top Bar Zone 3 and inspect Charts, Peer Matrix, Radar, Guidance Heatmap/Drift, Metric Selector popups, and Docs Modal.
  2. Reload the page.
- **Expected:** All components switch cleanly with high-contrast readable typography and persist the selected theme across reloads.

### TC-13: 10-Metric Guidance Entry, Direct vs. Estimated Basis & Structured Trail Revision
- **Steps:**
  1. Scroll to `#guidance`, click **+ Add Range**, verify the grouped 10-metric selector (`P&L Metrics` and `Balance Sheet, Capex & Asset Quality`).
  2. Select `Capex`, toggle **Estimated / Derived**, enter a `Derivation Basis`, `Low`/`High` bounds, `Speaker Name`, `Designation`, and `Annual Report` source type, then submit.
  3. Toggle the **`All · Direct · Estimated`** segmented filter in the Ranges table to verify filtering.
  4. Click **Trail** to open `GuidanceTrailDrawer`, verify the header `Estimated / Derived` cue and amber `Derivation Basis` callout box, click **Append Revision**, verify existing `Derivation Basis` pre-fills, record a raised Q2 revision with `Quarterly Report`, and submit.
- **Expected:** Table row displays `Estimated`, inline `Basis:`, and `Speaker · Designation · Annual Report`; basis filter accurately filters rows; Trail Drawer updates to 2 chronological revisions (`Initial` → `Raised`) with updated current range synced back to the table.

### TC-14: External LLM Non-Destructive Merge & H1/H2 Ending-Quarter Normalization
- **Steps:**
  1. With an existing manual guidance entry present, click **LLM Prompt & Import**.
  2. Confirm the generated prompt includes all 10 metrics, `guidanceBasis`, `speakerName`, `speakerDesignation`, `quarterly_report`/`annual_report`, and the H1/H2 ending-quarter rule.
  3. Paste a JSON payload containing an `H1 FY26` `ebitda` target and a `borrowings` target for the focused peer, verify the preview states non-destructive merge, and click **Import**.
- **Expected:** Prior manual entries remain intact alongside newly imported rows; `H1 FY26` normalizes to `Sep 2025` (`quarterly`, `Estimated` with auto-populated derivation note); `EBITDA` dynamically appears as a 5th row in the Reliability Heatmap and 5th toggle in the Guidance Drift chart.

---

## 4. Defect Severity Classification

| Severity | Definition | Release Action |
| :--- | :--- | :--- |
| **Critical / High** | Uncaught JS exception, broken persistence/reload, NaN in chart math, missing required feature, horizontal layout overflow | Blocks release — must be fixed and re-verified |
| **Medium** | Visual alignment glitch, weak contrast, incomplete empty state | Fix prior to final verification pass |
| **Low** | Minor copy or spacing polish | Fix opportunistically |
