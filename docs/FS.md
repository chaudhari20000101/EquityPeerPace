# EquityPeerPace — Functional Specification (FS)

**Document ID:** EPP-FS-001  
**Version:** 1.4  
**Product:** EquityPeerPace  
**Audience:** Product Owners, Engineers, QA Reviewers

---

## 1. Navigation & Workspace Shell

EquityPeerPace operates as a single-page analytical workbench structured around a sticky three-zone Top Bar and four vertically sequenced analytical sections:

| Top Bar Zone | Elements | Behavior |
| :--- | :--- | :--- |
| **Left (Brand)** | `EquityPeerPace` wordmark | Scrolls cleanly back to workspace top (`#top`) |
| **Center (Navigation)** | `Charts` · `Peer Matrix` · `Guidance` · `Financials` · `Docs` | Smooth anchor navigation to each section; `Docs` opens the in-app Documentation Viewer Modal |
| **Right (Theme & Primary CTA)** | `Light / Dark` toggle · `Extract Guidance` | Switches light/dark theme across all views; `Extract Guidance` runs batched server-side concall/filing guidance extraction across loaded peers |

---

## 2. Local Persistence & Workspace Lifecycle

### 2.1 Automatic IndexedDB Hydration
1. On application mount, EquityPeerPace reads `workspaceMeta` (`activeTickers`) and all stored company records from IndexedDB (`equitypeerpace-local-db`), automatically migrating existing records from legacy `peerpace-local-db` on first load if needed.
2. If cached records exist for the active basket, they render immediately into charts, Peer Matrix, Guidance, and Financials without hitting `/api/peer`.
3. Only tickers missing from IndexedDB are queued for live upstream fetching.
4. Every newly fetched stock, CSV price import, or Screener HTML import is immediately persisted back to IndexedDB, updating the quiet status readout (`Saved locally (N stocks) · <relative time>`).

### 2.2 Explicit Refresh (Cache Overwrite)
- **Global Refresh (`Refresh` button):** Re-fetches all live-sourced tickers in the active basket (`refresh: true`), bypassing server/client caches and overwriting IndexedDB with updated prices, financials, and timestamps. Manually imported Screener HTML stocks are preserved safely.
- **Per-Ticker Retry (`Retry` button):** Appears inline on any failed ticker alert; retries only that ticker and updates IndexedDB on success.

### 2.3 Portable Workspace Save / Load (`.json`)
- **Save JSON:** Serializes `{ app: "EquityPeerPace", schemaVersion: 1, exportedAt, activeTickers, peers, guidanceByTicker }` and triggers a browser download named `equitypeerpace-workspace-YYYY-MM-DD.json`.
- **Load JSON:** Reads a user-selected `.json` file (supporting both `EquityPeerPace` and legacy `PeerPace` exports), validates schema and ticker/table integrity, saves valid peers and active basket to IndexedDB, merges/restores guidance into `localStorage`, and refreshes all workspace views. Invalid files display a non-blocking inline alert without mutating existing state.

### 2.4 Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`)
- **Share HTML:** Generates a single, zero-dependency, offline-ready HTML5 file (`equitypeerpace-snapshot-<TICKERS>-<YYYY-MM-DD>.html`) capturing the exact active workspace state—including all active chart panes, Peer Matrix & Radar, Management Guidance (dynamic 10-metric Heatmap & 4Q Drift, Direct/Estimated basis, derivation rationales, structured speaker/source attribution, Ranges/Drivers/Trail Drawer), and Screener Financial Statements (including guided projections).
- **Display-Only Interactivity:** Recipients opening the `.html` file offline retain hover tooltips with synchronized cross-pane crosshairs, peer visibility/solo toggles, timeframe & zoom controls, Fair Comparison (0% Indexed), Multi Y-Axis (Fit Peers), Guidance overlay & Drift metric toggles, read-only Trail drawer, and Financial Statement tabs.
- **Strict Read-Only Boundary:** The exported HTML contains zero external CDN links, zero API/network calls, and zero controls for adding/removing peers, adding/reordering/changing panes, entering guidance, importing files, or exporting data.

---

## 3. Multi-Pane Synchronized Charts (`#charts`)

- **Sector-Adaptive 24-Metric Default Stack:** Opens with up to **24 full-width synchronized panes** in structured analytical order across 7 sections:
  - **Stock Price:** `Stock Price (₹)`
  - **Quarterly Results:** `Sales / Revenue`, `Operating / Financing Profit`, `OPM / Financing Margin %`, `Profit Before Tax`, `EPS`, `Gross NPA %` (banks), `Net NPA %` (banks)
  - **Balance Sheet:** `Borrowings`, `Other Liabilities`, `CWIP` (non-banks), `Other Assets`
  - **Cash Flows:** `Cash from Operating Activity`, `Net Cash Flow`
  - **Ratios:** `Inventory Days` (non-banks)
  - **Shareholding Pattern:** `Promoters %`, `FII %`, `DII %`, `Public %`, `No. of Shareholders`
  - **Quarterly Valuation:** `Quarterly P/E`, `Quarterly P/B`, `Quarterly EV / EBITDA` (non-banks), `Quarterly Market Cap / Sales`
  Non-bank baskets automatically load the 22 applicable defaults (without duplicating `Stock Price`), bank baskets automatically include `Gross NPA %` & `Net NPA %` while omitting non-bank-only defaults, and mixed baskets load all 24. A numbered **Pane Quick-Jump Strip** sits above the stack for 1-click scrolling, and **Reset Defaults** restores the active basket's default panes whenever customized.
- **Custom Searchable Metric Selector, Hover Guides & Keyboard Navigation:**
  - Each pane header uses a grouped, `<optgroup>`-style indented `MetricSelectorDropdown` with a top quick-search input filtering by metric label, short label, or category.
  - Supports complete keyboard navigation directly from the search box: `ArrowDown`/`ArrowUp` (wrap-around highlight), `PageDown`/`PageUp` (jump 6 items), `Home`/`End`, `Enter` (select highlighted metric), `Escape` (close and restore trigger focus), and `Tab`.
  - Hovering or keyboard-highlighting any dropdown item opens a structured **Metric Guide Popup** showing **What** (definition), **Peer check** (cross-peer comparison tip with bank vs. non-bank nuance), and **Direction** (interpretation of rising vs. falling trends). A persistent **`(i)` info button** beside the selector opens the same guide for the active metric.
- **Derived Formula Transparency & Valuation Cleanup:**
  - Redundant yearly valuation metrics (`Yearly P/E`, `Yearly EV/EBITDA`, `Yearly P/B`, `Yearly Market Cap / Sales`) are removed from the selector.
  - Whenever any derived **TTM** or **Valuation** metric is selected (everything calculated rather than read directly from Screener.in tables, excluding Stock Price), an inline **"How it's derived"** banner explains the exact formula and reporting-lag adjustment—and is also included in PDF and HTML snapshot exports.
- **Default Zoom Window & Analytical Modes:**
  - **Default Zoom (Last 13Q → Next 4Q):** On load and timeframe reset, the timeline zoom bar automatically focuses on the **last 13 quarters through the next 4 quarters** while retaining the full historical + multi-year forward guidance range (e.g., up to 3Y forward) accessible via handle dragging, **Reset**, or `5Y`.
  - **Fair Comparison (0% Indexed):** Re-bases all visible peers to `0%` at the left edge of the active zoomed window while preserving actual raw figures in tooltips (auto-disabled in single-stock mode).
  - **Multi Y-Axis (Fit Peers):** Assigns independent per-peer Y-axis domains so stocks with vastly different rupee scales fill the full vertical height simultaneously.
  - **Reporting Lag (+45d):** Shifts quarterly financial announcement timestamps forward by 45 days so fundamentals align with when investors actually received earnings news.
- **High-Resolution Vector PDF Export (`Export PDF`):**
  - Clicking **Export PDF** in the charts header downloads `EquityPeerPace_Charts_<TICKERS>_<YYYY-MM-DD>.pdf` (multi-page A4 landscape, 2 panes per page) rendered via pure vector graphics.
  - Captures Page 1 executive metadata & color-coded peer legend, every active filter (timeframe, exact zoomed window, 0% Indexed vs. Multi/Shared Y-Axis, hidden/solo peers, reporting lag), inline derivation notes, latest peer value readouts, and visible guidance overlays (Mid dashed, High/Low dotted, forward shaded zone, and Beat/In-Range/Missed markers).

---

## 4. Side-by-Side Peer Matrix & Peer Strength Radar (`#comparison`)

### 4.1 Responsive Split Layout
- **Desktop (`>= 1024px`):** Two-column split (`7/12` Peer Comparison Table on the left, `5/12` Peer Strength Radar card on the right) stretched to equal height.
- **Tablet & Mobile (`< 1024px`):** Clean single-column vertical stack with horizontal table scrolling inside its card container (zero viewport overflow).

### 4.2 Peer Strength Radar Behavior
- **Four Axes:**
  1. **Revenue Growth (YoY %):** Trailing 4Q Sales sum vs. prior 4Q Sales sum (fallback: latest FY vs. prior FY).
  2. **OPM (%):** Latest TTM Operating Profit Margin %.
  3. **Net Profit Margin (%):** `(TTM Net Profit / TTM Sales) × 100`.
  4. **EPS Growth (YoY %):** Trailing 4Q EPS sum vs. prior 4Q EPS sum (fallback: latest FY vs. prior FY).
- **Peer-Relative 0–100 Normalization:** For each axis across the active basket, `score = ((value - min) / (max - min)) × 100`. When only one peer is active or all peers share an identical metric value (`max === min`), the score defaults safely to a neutral `50`.
- **Focus Synchronization:** Clicking any table row or Radar legend ticker sets `focalTicker`, emphasizing that stock's polygon (`strokeWidth: 2.5`, higher fill opacity) while subtly softening peer overlays.
- **Tooltips & Basket Spread:** Hovering displays both the raw underlying percentage and the `0–100` score for every peer; the footer summarizes the current basket leader per axis.

---

## 5. Management Guidance Workbench (`#guidance`)

### 5.1 Peer Guidance Summary Cards & Dynamic Reliability Heatmap
- **Summary Cards:** One selectable card per loaded peer showing its 4-quarter color-coded badge strip (`In-Range`, `Beat`, `Missed`, `Mixed`, `Untracked`) and overall reliability tier (`High`, `Moderate`, `Low`, `Unrated`).
- **Dynamic 4-Quarter Reliability Heatmap:** Always displays the 4 core P&L metrics (`Sales / Revenue`, `OPM / NIM %`, `Net Profit (PAT)`, `EPS`) across the last 4 reported quarters, and **dynamically appends** any of the 6 expanded metrics (`EBITDA`, `Capex`, `Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`) whenever that company has guidance entries for them. Estimated cells display a subtle `Est.` cue. Clicking an evaluated cell opens the Revision Trail Drawer; clicking an untracked cell pre-fills the **Add Range** form for that exact `(metric, quarter)`.

### 5.2 4-Quarter Guidance Drift Trend Chart
- Positioned directly below the Reliability Heatmap inside the Guidance Workbench.
- Plots percentage delta from management's midpoint over the last 4 reported quarters:
  $$\text{Drift (\%)} = \frac{\text{Actual} - \text{Guided Midpoint}}{|\text{Guided Midpoint}|} \times 100$$
- **Reference Baseline & Direction-Aware Semantics:** A dashed `0%` horizontal line separates beats from misses. For higher-is-better metrics (`Sales`, `OPM`, `EBITDA`, `Net Profit`, `EPS`, `Capex`), positive drift (`> 0%`) is favorable (**Conservative**). For lower-is-better metrics (`Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`), negative drift (`< 0%`) is favorable (**Conservative**), with tooltip colors and bias badges inverting automatically.
- **Dynamic Metric Toggles:** Displays independent toggle buttons for the 4 core metrics plus any active expanded metrics (auto-enabling newly active expanded metrics; at least one metric always remains active).
- **Tooltips & Bias Summary:** Hovering any quarter displays exact Guided Midpoint, Reported Actual, `Est.` indicator when derived, and signed `%` drift; the footer strip summarizes each active metric's 4Q average drift and directional bias (`Conservative`, `Aligned`, `Aggressive`, `Unrated`).
- **Empty State:** When no quarterly midpoints have been logged yet, shows an inline prompt with a 1-click button to record the latest quarter's guidance.

### 5.3 Ranges, Direct vs. Estimated Basis, Unit Drivers, Revision Trails & Non-Destructive LLM Workflow
- **Grouped 10-Metric Selector & Units:** The **Add Range** form groups metrics into **P&L Metrics** (`Sales`, `OPM / NIM %`, `EBITDA`, `Net Profit`, `EPS`) and **Balance Sheet, Capex & Asset Quality** (`Capex`, `Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`), dynamically constraining unit types (`YoY Growth %`, `Absolute ₹ Cr`, `Margin / Ratio %`, `EPS ₹`, `Days`) and auto-parsing qualitative phrases (`"mid-teens"` → `14–16%`).
- **Direct vs. Estimated (Derived) Basis:** Both **Add Range** and **Append Revision** include a `Direct` / `Estimated` segmented toggle. Selecting `Estimated` reveals a required **Derivation Basis** field recording how the range was inferred from unit drivers, ratios, or half-yearly targets. The Ranges table provides an **`All · Direct · Estimated`** segmented filter and renders inline `Basis:` notes, `Estimated` cues, and structured `Speaker · Designation · Source` attribution.
- **H1 / H2 Ending-Quarter Normalization:** Entering or importing a half-yearly period (e.g., `H1 FY26`, `H2 FY27E`) displays an inline hint and automatically normalizes the entry onto its ending quarter (`Sep 2025` / `Mar 2027`) with `frequency: 'quarterly'`, `guidanceBasis: 'estimated'`, and an appended derivation note so it aligns cleanly with the +45-day chart reporting lag without introducing a separate half-yearly cadence.
- **Structured Attribution & Full Source Types:** Both **Add Range**, **Add Driver**, and **Append Revision** capture separate **Speaker Name** and **Designation** fields alongside seven disclosure types: `Concall`, `Presentation`, `Business Update`, `Quarterly Report`, `Annual Report`, `Exchange Filing`, and `Other`.
- **Revision Trail Drawer:** Slide-over chronological audit trail (`Initial`, `↑ Raised`, `↓ Lowered`, `↔ Narrowed`, `↔ Widened`, `→ Reiterated`) displaying a header `Direct Guidance` / `Estimated / Derived` indicator, a dedicated amber **Derivation Basis** callout box when estimated, direction-aware revision colors, and an inline **Append Revision** form (pre-filling existing derivation notes on estimated entries).
- **Expanded Chart Overlays & Tooltips:** Matching fundamental panes (`Sales`, `OPM`, `EBITDA/Operating Profit`, `Net Profit`, `EPS`, `Capex/CWIP`, `Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`) render Low/Mid/High guidance overlays with tooltips displaying `Estimated` cues, `Basis:` rationales, direction-aware revision status, and `Speaker · Source` attribution.
- **LLM Prompt & Non-Destructive Merge:** **Re-scan Concalls** (server-side AI search) and **LLM Prompt & Import** cover all 10 metrics, Direct/Estimated basis, H1/H2 ending-quarter mapping, and structured speakers, and merge incoming entries non-destructively into existing records (`mergeManagementGuidance`) so manual entries, derivation notes, and prior revision history are preserved.

---

## 6. Screener Financial Statements (`#financials`)

- Displays clean 1st-level tables for the focused stock across six tabs: **Quarters**, **Profit & Loss**, **Balance Sheet**, **Cash Flow**, **Ratios**, and **Shareholding**.
- Automatically appends up to **3 forward projected FY columns** to the Profit & Loss table whenever explicit management or analyst guidance exists.

---

## 7. In-App Documentation Modal

- Triggered via **Docs** in the Top Bar.
- Renders all five `/docs/*.md` documents (`RS`, `FS`, `DS`, `UM`, `TP`) via a safe pure-React Markdown renderer (zero raw HTML injection).
- Provides document tabs, live keyword search with match count, clickable section outline sidebar (desktop), **Copy Markdown**, **Download `.md`**, and `Escape`/backdrop close.
