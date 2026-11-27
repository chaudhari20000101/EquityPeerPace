# EquityPeerPace — Design Specification (DS)

**Document ID:** EPP-DS-001  
**Version:** 1.4  
**Product:** EquityPeerPace  
**Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts 3, jsPDF, Express.js, Cheerio

---

## 1. System Architecture

EquityPeerPace follows a lightweight **Local-First SPA + Stateless Proxy** architecture. No hosted database is required: the Express server acts solely as a stateless CORS/scraping/AI proxy with a short-lived in-memory response cache, while all durable user state lives locally in Browser IndexedDB and `localStorage` (with portable `.json`, offline `.html`, and vector `.pdf` exports).

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        EquityPeerPace Browser SPA                          │
│                                                                            │
│  TopBar ──► ThemeContext (Light/Dark) + DocumentationModal (/docs/*.md)    │
│                                                                            │
│  PeerBasketBar ◄──► Local Persistence & Offline Export Layer               │
│                       ├── IndexedDB (equitypeerpace-local-db + migration)  │
│                       ├── localStorage (equitypeerpace:guidance:v2)        │
│                       ├── Portable Workspace .json Save / Load             │
│                       ├── Read-Only Interactive HTML Snapshot (Share HTML) │
│                       └── Vector Multi-Page PDF Report (Export PDF / jsPDF)│
│                                                                            │
│  Analytical Views (Pure Derived Models in src/utils/*.ts)                  │
│   ├── MultiPaneCharts (24 Sector-Adaptive Defaults + MetricSelectorDropdown│
│   │                    + 13Q→4Q Default Zoom + Derivation Banners + PDF)   │
│   ├── PeerComparisonMatrix (Metrics Table + Side-by-Side PeerRadarChart)   │
│   ├── GuidanceSection (Reliability Heatmap + GuidanceDriftChart + Trails)  │
│   └── ScreenerTables (1st-Level Tables + Up to 3Y Projected P&L)           │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ Only on IndexedDB Cache Miss or Refresh
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                   Express Proxy Server (Port 3000)                         │
│  • POST /api/peer              (Screener + Yahoo→Moneycontrol→Groww)       │
│  • POST /api/peer/import-html  (Offline Screener.in HTML parser)           │
│  • POST /api/peer/import-price-csv (Historical OHLC/Close CSV parser)      │
│  • POST /api/guidance          (Server-side Gemini Search Grounding)       │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Data Model & Persistence Design

### 2.1 IndexedDB Schema (`equitypeerpace-local-db`, Version 1)

| Object Store | Key Path | Stored Record Structure | Purpose |
| :--- | :--- | :--- | :--- |
| `peers` | `ticker` | `{ ticker: string, peer: CompanyPeerData, savedAt: string }` | Stores full 5Y weekly prices and 6 Screener financial tables per stock |
| `workspaceMeta` | `id` | `{ id: "active-workspace", activeTickers: string[], lastSavedAt: string, schemaVersion: 1 }` | Restores exact active peer basket ordering on restart |

- **Legacy Migration:** On `loadLocalWorkspaceFromDb()`, if `equitypeerpace-local-db` is empty and a legacy `peerpace-local-db` exists, EquityPeerPace copies stored peers and `activeTickers` forward automatically.

### 2.2 Guidance Storage, Enhanced Schema & Legacy Key Migration
- **Primary Key:** `equitypeerpace:guidance:v2` in `window.localStorage`.
- **Legacy Migration:** On `loadStoredGuidanceMap()`, if `equitypeerpace:guidance:v2` is absent, EquityPeerPace checks legacy keys in order (`peerpace:guidance:v2`, then `peerlens:guidance:v2`), parses, normalizes, and writes the records forward into `equitypeerpace:guidance:v2` seamlessly.
- **Expanded Guidance Types (`src/types/financial.ts`):**
  - `GuidanceMetric` (10 metrics): `'sales' | 'opm' | 'ebitda' | 'net_profit' | 'eps' | 'capex' | 'borrowings' | 'gross_npa' | 'net_npa' | 'inventory_days'`
  - `GuidanceValueType`: `'growth_pct' | 'margin_pct' | 'absolute_cr' | 'eps_inr' | 'days'`
  - `GuidanceBasis`: `'direct' | 'estimated'` (paired with optional `derivationBasis?: string` on entries, revisions, chart markers, heatmap cells, and drift details)
  - `GuidanceSourceType` (7 types): `'concall' | 'presentation' | 'business_update' | 'quarterly_report' | 'annual_report' | 'exchange_filing' | 'other'`
  - **Structured Speaker Attribution:** Optional `speakerName?: string` and `speakerDesignation?: string` alongside backward-compatible `speaker: string` (`parseSpeakerAttribution` handles `"Name (Designation)"`, `"Name, Designation"`, `"Name - Designation"`, `"Name · Designation"`, and role-only strings).
- **Non-Destructive Merge (`mergeManagementGuidance`):** Combines incoming AI-extracted or LLM-imported records with existing local records per ticker by matching `(metric, frequency, periodEndDate)` entries, deduplicating revisions by `(asOfQuarter, reportedDate, low, high)`, recomputing chronological revision directions (`recomputeRevisionDirections`), preserving manual entries and `derivationBasis` rationales, and unioning drivers/sources.

### 2.3 Portable Workspace Snapshot (`EquityPeerPaceWorkspaceSnapshot`, v1)

```json
{
  "app": "EquityPeerPace",
  "schemaVersion": 1,
  "exportedAt": "2026-11-26T08:00:00.000Z",
  "activeTickers": ["TRENT", "V2RETAIL", "VMART", "STYLEBAAZA"],
  "peers": { "TRENT": { "ticker": "TRENT", "weeklyPrices": [], "screener": {} } },
  "guidanceByTicker": { "TRENT": { "ticker": "TRENT", "entries": [], "drivers": [] } }
}
```

Import validation (`parseWorkspaceImportJson`) enforces:
1. Top-level non-array JSON object (accepts both `"EquityPeerPace"` and legacy `"PeerPace"` snapshots).
2. Regex validation for NSE/BSE ticker identifiers (`/^[A-Z0-9&-]{1,20}$/`).
3. Structural validation of `weeklyPrices` array and `screener.{quarters, profitLoss, topRatios}`.
4. Safe normalization of `guidanceByTicker` via `parseImportedGuidancePayload`.
5. Rejection of empty or corrupted snapshots without mutating existing state.

### 2.4 Self-Contained Read-Only HTML Snapshot (`src/utils/htmlSnapshotExport.ts`)
- **Pre-Aligned Payload (`ReadOnlySnapshotPayload`, `schemaVersion: 1`):** Compiles the exact master weekly timeline (5Y historical + up to 3Y forward guidance horizon), raw aligned series for every active chart pane, inline derivation notes, Low/Mid/High guidance overlays, Peer Matrix & Radar summaries, evaluated 4Q Reliability Heatmap & Guidance Drift series, sanitized revision trails/drivers, and full Screener tables + projected P&L columns.
- **Zero-Dependency Inline Viewer:** Embeds the payload inside `<script id="equitypeerpace-snapshot-data" type="application/json">` alongside inline institutional CSS and a vanilla JavaScript DOM/SVG renderer (`createElement` / `createElementNS` / `textContent`). Because raw weekly values are embedded, the recipient can dynamically slice timeframe/zoom windows (defaulting to the last 13 quarters through next 4 quarters), rebase **Fair Comparison (0% Indexed)**, compute per-peer **Multi Y-Axis** domains, toggle peers/solo, scrub synchronized cross-pane hover crosshairs, toggle Drift curves, open the read-only Revision Trail drawer, and switch Financial Statement tabs completely offline (`file://`, 0 network requests).
- **Filename Convention:** `equitypeerpace-snapshot-<UP_TO_4_TICKERS>-<YYYY-MM-DD>.html` (generated via `getSnapshotExportFilename`).

### 2.5 High-Resolution Vector PDF Chart Report (`src/utils/pdfChartExport.ts`)
- **Pure Vector Rendering (`jsPDF`):** Draws every chart directly with vector primitives (polylines, dashed/dotted guidance paths, verdict circles, multi-rail Y-axes, X-axis ticks, shaded forward guidance zone, and crisp Helvetica/Courier typography) on **A4 Landscape** pages (`297×210 mm`, **2 chart panes per page**). Avoids DOM raster capture (`html2canvas` Tailwind v4 `oklch` incompatibilities and DPI blur) and avoids `window.open` popups (downloads cleanly via Blob save).
- **Text Sanitization (`sanitizePdfText`):** Normalizes Unicode currency/math glyphs (`₹` → `Rs.`, `÷` → `/`, `×` → `x`, `≤`/`≥`, em/en-dashes, arrows) into WinAnsi-safe text so built-in Helvetica and Courier PDF fonts never render garbled glyphs.
- **Filter & Overlay Fidelity:** Page 1 renders an executive report banner capturing generation date, chart count, exact zoomed date span & week count, timeframe, scale mode (`0% Indexed` / `Multi Y-Axis` / `Shared Y-Axis`), reporting lag, guidance overlay state, hidden/solo peer filters, color-coded peer legend, and guidance legend. Each chart card renders its derivation note (when applicable), latest peer value ribbon, actual reported dots, and Low/Mid/High guidance overlays (`getPeerGuidanceDataKeys`).
- **Filename Convention:** `EquityPeerPace_Charts_<UP_TO_4_TICKERS>_<YYYY-MM-DD>.pdf` (`getPdfExportFilename`).

---

## 3. Core Analytical Algorithms

### 3.1 Guidance Evaluation, H1/H2 Mapping & Direction-Aware Drift (`src/utils/guidance.ts`)
- **Screener Table Routing (`getScreenerTableForGuidanceMetric`):** Routes actual lookups across `quarters` (`sales`, `opm`, `ebitda`, `net_profit`, `eps`, `gross_npa`, `net_npa`), `profitLoss` (yearly P&L), `balanceSheet` (`borrowings`, `capex`/CWIP), and `ratios` (`inventory_days`), and maps chart overlays across all matching panes (`getGuidanceMappingForChartMetric`, including yearly NPA onto quarterly NPA panes).
- **H1/H2 Ending-Quarter Normalization (`normalizeHalfYearPeriodLabel` & `resolveGuidancePeriodDate`):** Maps `H1 FYxx → Sep 20(xx-1) (YYYY-09-30)` and `H2 FYxx → Mar 20xx (YYYY-03-31)` as `frequency: 'quarterly'` and `guidanceBasis: 'estimated'` with an automatic derivation note, aligning with the +45-day chart reporting lag.
- **Direction-Aware Verdicts (`isLowerBetterMetric` & `evaluateEntryPromiseVsDelivery`):**
  - Higher-is-better (`sales`, `opm`, `ebitda`, `net_profit`, `eps`, `capex`): `actual > high` → **Beat**, `actual < low` → **Missed**, otherwise **In-Range**.
  - Lower-is-better (`borrowings`, `gross_npa`, `net_npa`, `inventory_days`): `actual < low` → **Beat**, `actual > high` → **Missed**, otherwise **In-Range**.
- **Guidance Drift Formula (`computeGuidanceDriftSeries`):** For each of the company's last 4 reported quarterly columns in Screener.in (`quarters`), EquityPeerPace aligns quarterly guidance entries (within `±20` days of quarter-end) and resolves growth/margin/absolute/days targets into chart-native units (`Low`, `Mid`, `High`):

$$\text{Drift \%} = \text{round}_1\left(\frac{\text{Actual} - \text{Mid}}{|\text{Mid}|} \times 100\right)$$

- **Zero-Midpoint Guard:** If `Mid === 0`, `driftPct` returns `null` (prevents `Infinity` / `NaN`).
- **Direction-Aware Bias Classification:** Let `signedFavorableDrift = isLowerBetterMetric(metric) ? -avgDriftPct : avgDriftPct`:
  - `signedFavorableDrift > +1.0%` → **Conservative** (actuals consistently beat guidance)
  - `signedFavorableDrift < -1.0%` → **Aggressive** (actuals consistently miss guidance)
  - `-1.0% <= signedFavorableDrift <= +1.0%` → **Aligned**
  - `evaluatedQuarters === 0` → **Unrated**
- **Dynamic Active Metrics (`activeMetrics`):** Both `computeGuidanceReliabilityHeatmap` and `computeGuidanceDriftSeries` always emit the 4 core P&L metrics (`CORE_GUIDANCE_METRICS`) and dynamically append any of the 6 expanded metrics that have entries for that peer.

### 3.2 Peer Radar Normalization (`computePeerRadarMetrics`)
1. **Metric Extraction per Peer:**
   - **Revenue Growth (YoY %):** Sum of latest 4 dated quarters vs. prior 4 dated quarters when `>= 8` quarterly columns exist; otherwise latest dated FY vs. prior dated FY.
   - **OPM (%):** Latest TTM Operating Profit Margin % from `getLatestTtmBaseline`.
   - **Net Profit Margin (%):** `(TTM Net Profit / TTM Sales) × 100` (requires `TTM Sales > 0`).
   - **EPS Growth (YoY %):** Trailing 4Q EPS sum vs. prior 4Q EPS sum when `>= 8` quarters exist; otherwise latest FY EPS vs. prior FY EPS.
2. **Peer-Relative 0–100 Min-Max Scaling:**
   For each axis across finite peer values $V$:
   - Let $v_{\min} = \min(V)$, $v_{\max} = \max(V)$.
   - If $|v_{\max} - v_{\min}| < 10^{-9}$ (single peer or tied peers): `score = 50`.
   - Otherwise: `score = round_1(((v - v_min) / (v_max - v_min)) * 100)`.
   - Raw percentages are preserved in `rawByTicker` alongside normalized scores in `scoresByTicker` so tooltips always display exact figures.

### 3.3 Weekly Price Fallback Waterfall
1. **Yahoo Finance** (`v8/finance/chart`, 5Y weekly) — primary source.
2. **Moneycontrol** (price history API) — automatic backup 1, resampled onto canonical IST week-Friday slots.
3. **Groww** (charting API) — automatic backup 2, resampled onto canonical IST week-Friday slots.
4. **User CSV Upload** (`/api/peer/import-price-csv`) — manual override supporting NSE/BSE/Yahoo/TradingView/Screener CSV date/close headers.

### 3.4 Sector-Adaptive 24-Metric Default Stack (`DEFAULT_CHART_METRIC_KEYS`)
EquityPeerPace initializes a single-column full-width stack from 24 ordered default keys across 7 categories (`buildDefaultChartPanes` + `reconcileChartPanesForAvailable`), automatically filtering unavailable sector-specific keys without creating duplicate `stock_price` panes:

| Category | Default Metric Keys (`DEFAULT_CHART_METRIC_KEYS`) | Sector Adaptation |
| :--- | :--- | :--- |
| **Stock Price (1)** | `stock_price` | Always included |
| **Quarterly Results (7)** | `q_sales`, `q_op`, `q_opm`, `q_pbt`, `q_eps`, `q_gross_npa`, `q_net_npa` | `q_gross_npa` & `q_net_npa` load automatically for banks/mixed baskets and are omitted for non-bank baskets |
| **Balance Sheet (4)** | `bs_borrowings`, `bs_other_liabilities`, `bs_cwip`, `bs_other_assets` | `bs_cwip` loads for non-banks/mixed baskets |
| **Cash Flows (2)** | `cf_operating`, `cf_net` | Always included when reported |
| **Ratios (1)** | `ratio_inventory_days` | Loads for non-banks/mixed baskets |
| **Shareholding Pattern (5)** | `shp_promoters`, `shp_fii`, `shp_dii`, `shp_public`, `shp_shareholders` | Always included when reported |
| **Quarterly Valuation (4)** | `val_q_pe`, `val_q_pb`, `val_q_ev_ebitda`, `val_q_mcap_sales` | `val_q_ev_ebitda` loads for non-banks/mixed baskets; yearly valuation items removed |

- **Default Zoom Window (`getInitialZoomWindowForTimeframe`):** Automatically slices the initial zoom selection to the **last 13 quarters (~3.25Y historical) through the next 4 quarters (~1Y forward)** while keeping the entire multi-year timeline track available via Timeline Zoom Bar dragging, **Reset**, or `5Y`.
- **Derivation Banners (`getMetricDerivationNote`):** Returns concise formula explanations strictly for derived **TTM** and **Valuation** metrics (excluding `stock_price` and direct Screener.in rows), rendered inline on each pane and embedded into PDF and HTML exports.
- **Searchable Metric Guides & Keyboard Navigation (`src/utils/metricGuides.ts`, `MetricSelectorDropdown.tsx`):** Every `MetricKey` maps to a structured `{ what, peerCheck, direction }` guide with universal plus bank vs. non-bank guidance. `filterMetricCategories` powers live category-preserving search and `getNextMetricOptionKey` drives deterministic `ArrowDown`/`ArrowUp`/`PageDown`/`PageUp`/`Home`/`End` navigation.
- When panes deviate from the sector default layout, **Reset Defaults** restores `buildDefaultChartPanes(availableMetrics)`. Panes with zero finite points across all visible peers render a compact `112px` inline empty-state notice.

---

## 4. Visual Design System

| Token / Rule | Specification |
| :--- | :--- |
| **Typography** | Display: `Plus Jakarta Sans` · Body: `Public Sans` · Numerals/Code: `IBM Plex Mono` (`tabular-nums`) |
| **Surface Palette (Light / Dark)** | Light: Canvas `#F8FAFC` (`bg-slate-50`), Card `#FFFFFF` (`bg-white`), Border `#E2E8F0` · Dark: Canvas `#020617` (`bg-slate-950`), Card `#0F172A` (`bg-slate-900`), Border `#1E293B` |
| **Semantic Accents** | Cobalt `#2563EB` (primary CTA / Sales), Emerald `#059669` (beat / OPM), Amber `#D97706` (warning / PAT), Crimson `#DC2626` (miss / error), Violet `#7C3AED` (EPS) |
| **Elevation** | Single-elevation flat cards (`1px` border); no nested cards-within-cards, no decorative `border-l-4` stripes, no pulsing status dots |
| **Top Bar Contract** | Single row, 3 zones (`EquityPeerPace` — 5 single-line nav controls — Light/Dark toggle + 1 primary CTA) |

---

## 5. Security & Safety Boundaries

- **Server-Side Secrets Only:** `GEMINI_API_KEY` stays strictly in server `process.env` and is never shipped to the client bundle.
- **No Raw HTML Injection:** Both the in-app Documentation Modal (typed React AST renderer) and the standalone Read-Only HTML Snapshot viewer (pure `createElement` / `createElementNS` / `textContent` DOM builders) avoid `dangerouslySetInnerHTML` and untrusted `innerHTML` concatenation.
- **Snapshot Script-Tag Escaping (`serializeJsonForScriptTag`):** Embedded JSON escapes `<`, `>`, `&`, `U+2028`, and `U+2029` so company names, notes, or quotes containing `</script>` or `<!--` can never break out of `<script type="application/json">`.
- **Input Validation:** Ticker symbols, Screener URLs, CSV uploads, and Workspace JSON files are validated against strict schemas/regexes before processing.
- **Safe External Links (`sanitizeHttpUrl`):** All user-entered or extracted source URLs are validated strictly to `http://` or `https://` schemes (blocking `javascript:` and `data:` links) both during export and at render time, and opened with `rel="noopener noreferrer"`.
- **Zero-Network Snapshot Boundary:** Exported `.html` snapshots contain zero `/api/*` endpoints, zero `fetch()` / `XMLHttpRequest` calls, zero external CDN/font requests, and zero data-mutation or export UI controls.
