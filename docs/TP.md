# EquityPeerPace — Test Plan (TP)

**Document ID:** EPP-TP-001  
**Version:** 1.2  
**Product:** EquityPeerPace  
**Verification Strategy:** Deterministic Unit Tests (`node:test`) + Static Build/Lint + Headless Browser E2E Verification

---

## 1. Test Objectives & Quality Gates

Every EquityPeerPace release must satisfy four mandatory gates prior to sign-off:
1. **Unit Test Gate (`npx tsx --test`):** 100% pass rate across all pure financial, guidance, drift, radar normalization, CSV parsing, and workspace persistence test suites.
2. **TypeScript & Production Build Gate (`npm run build`):** Zero compilation or bundling errors.
3. **Static Lint Gate (`npm run lint`):** Zero TypeScript/ESLint errors or unresolved symbols.
4. **Headless Browser Verification (Playwright):** Live end-to-end validation across desktop (`1440×900`) and mobile (`390×844`) viewports with zero uncaught console errors and zero horizontal overflow.

---

## 2. Automated Unit Test Matrix

| Suite | Module Covered | Key Test Cases |
| :--- | :--- | :--- |
| **Valuation & Radar** | `src/utils/valuation.test.ts` | Reporting lag offsets, period-end parsing, rolling TTM P/E, aligned chart panes, zoom window clamping, **Peer Radar 0–100 min-max normalization**, single-stock neutral `50` fallback, equal-value tie guard, missing metric null safety |
| **Guidance, Heatmap & Drift** | `src/utils/guidance.test.ts` | Qualitative phrase parsing, revision direction classification, Promise-vs-Delivery verdicts, 4-quarter Reliability Heatmap aggregation, **Guidance Drift `%` midpoint delta math**, zero-midpoint guard, average drift & bias classification (`Conservative` / `Aggressive` / `Aligned`), legacy `peerpace:guidance:v2` / `peerlens:guidance:v2` → `equitypeerpace:guidance:v2` migration |
| **Workspace Persistence** | `src/utils/localWorkspaceDb.test.ts` | `createWorkspaceExportJson` round-trip serialization, `parseWorkspaceImportJson` valid multi-peer + guidance import (including legacy `app: "PeerPace"` compatibility), rejection of invalid JSON / malformed peer payloads / empty snapshots, relative timestamp formatting |
| **Read-Only HTML Snapshot** | `src/utils/htmlSnapshotExport.test.ts` | `buildReadOnlySnapshotPayload` fidelity across Expanded 8 panes, Radar, Guidance Drift & projected P&L; `getSnapshotExportFilename`; `sanitizeHttpUrl` (`http:`/`https:`-only); `serializeJsonForScriptTag` (`</script>` / `<!--` escaping); zero-CDN, zero-API, zero-mutation HTML invariants |
| **Price & Screener Parsers** | `server/priceBackup.test.ts`, `server/screenerParser.test.ts` | Moneycontrol/Groww weekly grid alignment, multi-format historical price CSV parsing, 1st-level Screener HTML table extraction |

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

### TC-07: Expanded 8 Default Panes, Quick-Jump Strip & Reset 8 Defaults
- **Steps:**
  1. Load default peer basket at `1440×900` and inspect `#charts`.
  2. Verify 8 full-width single-column panes render in exact order (`stock_price`, `q_sales`, `q_opm`, `q_net_profit`, `q_eps`, `hist_pe`, `ratio_roce`, `cf_operating`) along with the 8-button numbered **Pane Quick-Jump Strip**.
  3. Confirm **Reset 8 Defaults** is hidden while on defaults.
  4. Remove Pane 8, confirm **Reset 8 Defaults** appears, and click it.
- **Expected:** Removing a pane drops count to 7 and reveals **Reset 8 Defaults**; clicking **Reset 8 Defaults** immediately restores all 8 default panes in order and hides the reset button.

### TC-08: Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`)
- **Steps:**
  1. Click **Share HTML** in the toolbar and save the downloaded `equitypeerpace-snapshot-*.html` file.
  2. Open the saved `.html` file directly via `file://` in a browser with network request and console error monitoring enabled.
  3. Hover over Chart Pane 1 to verify synchronized cross-pane vertical crosshairs and floating tooltips.
  4. Toggle **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, `1Y` timeframe, zoom sliders, Peer Matrix row focus, Peer Strength Radar, Guidance Drift metric toggles, read-only Revision Trail drawer (`Escape` close), and Financial Statement tabs.
  5. Audit the rendered DOM at both `1440×900` and `390×844`.
- **Expected:** `0` external network requests, `0` console/page errors, `0px` horizontal overflow on desktop and mobile, all 8 SVG panes + 4-axis Radar + 4Q Heatmap/Drift + Financial tables interactive, and strict absence of all mutation, fetching, data-entry, and import/export controls (`Add Stock`, `Add Chart Pane`, `Add Range`, `Add Driver`, `Save JSON`, `Load JSON`, `Share HTML`, `Extract Guidance`, `Refresh`, `Import HTML`, `Price CSV`).

---

## 4. Defect Severity Classification

| Severity | Definition | Release Action |
| :--- | :--- | :--- |
| **Critical / High** | Uncaught JS exception, broken persistence/reload, NaN in chart math, missing required feature, horizontal layout overflow | Blocks release — must be fixed and re-verified |
| **Medium** | Visual alignment glitch, weak contrast, incomplete empty state | Fix prior to final verification pass |
| **Low** | Minor copy or spacing polish | Fix opportunistically |
