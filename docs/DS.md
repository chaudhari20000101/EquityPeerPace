# EquityPeerPace — Design Specification (DS)

**Document ID:** EPP-DS-001  
**Version:** 1.2  
**Product:** EquityPeerPace  
**Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Recharts 3, Express.js, Cheerio

---

## 1. System Architecture

EquityPeerPace follows a lightweight **Local-First SPA + Stateless Proxy** architecture. No hosted database is required: the Express server acts solely as a stateless CORS/scraping/AI proxy with a short-lived in-memory response cache, while all durable user state lives locally in Browser IndexedDB and `localStorage` (with portable `.json` file export/import).

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                        EquityPeerPace Browser SPA                          │
│                                                                            │
│  TopBar ──► DocumentationModal (raw Vite imports from /docs/*.md)          │
│                                                                            │
│  PeerBasketBar ◄──► Local Persistence & Offline Export Layer               │
│                       ├── IndexedDB (equitypeerpace-local-db + migration)  │
│                       ├── localStorage (equitypeerpace:guidance:v2)        │
│                       ├── Portable Workspace .json Save / Load             │
│                       └── Read-Only Interactive HTML Snapshot (Share HTML) │
│                                                                            │
│  Analytical Views (Pure Derived Models in src/utils/*.ts)                  │
│   ├── MultiPaneCharts (Expanded 8 Full-Width Stack + Quick-Jump Strip)     │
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

### 2.2 Guidance Storage & Legacy Key Migration
- **Primary Key:** `equitypeerpace:guidance:v2` in `window.localStorage`.
- **Legacy Migration:** On `loadStoredGuidanceMap()`, if `equitypeerpace:guidance:v2` is absent, EquityPeerPace checks legacy keys in order (`peerpace:guidance:v2`, then `peerlens:guidance:v2`), parses, normalizes, and writes the records forward into `equitypeerpace:guidance:v2` seamlessly.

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
- **Pre-Aligned Payload (`ReadOnlySnapshotPayload`, `schemaVersion: 1`):** Compiles the exact master weekly timeline (5Y historical + up to 3Y forward guidance horizon), raw aligned series for every active chart pane, Low/Mid/High guidance overlays, Peer Matrix & Radar summaries, evaluated 4Q Reliability Heatmap & Guidance Drift series, sanitized revision trails/drivers, and full Screener tables + projected P&L columns.
- **Zero-Dependency Inline Viewer:** Embeds the payload inside `<script id="equitypeerpace-snapshot-data" type="application/json">` alongside inline institutional CSS and a vanilla JavaScript DOM/SVG renderer (`createElement` / `createElementNS` / `textContent`). Because raw weekly values are embedded, the recipient can dynamically slice timeframe/zoom windows, rebase **Fair Comparison (0% Indexed)**, compute per-peer **Multi Y-Axis** domains, toggle peers/solo, scrub synchronized cross-pane hover crosshairs, toggle Drift curves, open the read-only Revision Trail drawer, and switch Financial Statement tabs completely offline (`file://`, 0 network requests).
- **Filename Convention:** `equitypeerpace-snapshot-<UP_TO_4_TICKERS>-<YYYY-MM-DD>.html` (generated via `getSnapshotExportFilename`).

---

## 3. Core Analytical Algorithms

### 3.1 Guidance Drift Formula (`computeGuidanceDriftSeries`)
For each of the company's last 4 reported quarterly columns in Screener.in (`quarters`), EquityPeerPace aligns quarterly guidance entries (within `±20` days of quarter-end) and resolves growth/margin/absolute targets into chart-native units (`Low`, `Mid`, `High`):

$$\text{Drift \%} = \text{round}_1\left(\frac{\text{Actual} - \text{Mid}}{|\text{Mid}|} \times 100\right)$$

- **Zero-Midpoint Guard:** If `Mid === 0`, `driftPct` returns `null` (prevents `Infinity` / `NaN`).
- **Per-Metric Bias Classification:**
  - `avgDriftPct > +1.0%` → **Conservative** (actuals consistently exceed midpoint)
  - `avgDriftPct < -1.0%` → **Aggressive** (actuals consistently trail midpoint)
  - `-1.0% <= avgDriftPct <= +1.0%` → **Aligned**
  - `evaluatedQuarters === 0` → **Unrated**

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

### 3.4 Expanded 8 Default Chart Pane Configuration (`DEFAULT_PANES`)
EquityPeerPace initializes a single-column full-width stack of 8 synchronized panes (`275px` plot height for Stock Price, `210px` for fundamental panes) in exact analytical sequence:

| # | MetricKey | Label | Unit |
| :--- | :--- | :--- | :--- |
| `01` | `stock_price` | Stock Price | `₹` |
| `02` | `q_sales` | Quarterly Sales / Revenue | `₹ Cr` |
| `03` | `q_opm` | Quarterly OPM / Financing Margin | `%` |
| `04` | `q_net_profit` | Quarterly Net Profit | `₹ Cr` |
| `05` | `q_eps` | Quarterly EPS | `₹` |
| `06` | `hist_pe` | Historical P/E Ratio | `x` |
| `07` | `ratio_roce` | ROCE | `%` |
| `08` | `cf_operating` | Cash from Operating Activity | `₹ Cr` |

When panes deviate from `DEFAULT_PANES`, `isDefaultPanes` evaluates `false` and exposes the **Reset 8 Defaults** control. Panes with zero finite points across all visible peers render a compact `112px` inline empty-state notice.

---

## 4. Visual Design System

| Token / Rule | Specification |
| :--- | :--- |
| **Typography** | Display: `Plus Jakarta Sans` · Body: `Public Sans` · Numerals/Code: `IBM Plex Mono` (`tabular-nums`) |
| **Surface Palette** | Canvas `#F8FAFC` (`bg-slate-50`), Card `#FFFFFF` (`bg-white`), Hairline Border `#E2E8F0` (`border-slate-200`) |
| **Semantic Accents** | Cobalt `#2563EB` (primary CTA / Sales), Emerald `#059669` (beat / OPM), Amber `#D97706` (warning / PAT), Crimson `#DC2626` (miss / error), Violet `#7C3AED` (EPS) |
| **Elevation** | Single-elevation flat cards (`1px` border); no nested cards-within-cards, no decorative `border-l-4` stripes, no pulsing status dots |
| **Top Bar Contract** | Single row, 3 zones (`EquityPeerPace` — 5 single-line nav controls — 1 primary CTA) |

---

## 5. Security & Safety Boundaries

- **Server-Side Secrets Only:** `GEMINI_API_KEY` stays strictly in server `process.env` and is never shipped to the client bundle.
- **No Raw HTML Injection:** Both the in-app Documentation Modal (typed React AST renderer) and the standalone Read-Only HTML Snapshot viewer (pure `createElement` / `createElementNS` / `textContent` DOM builders) avoid `dangerouslySetInnerHTML` and untrusted `innerHTML` concatenation.
- **Snapshot Script-Tag Escaping (`serializeJsonForScriptTag`):** Embedded JSON escapes `<`, `>`, `&`, `U+2028`, and `U+2029` so company names, notes, or quotes containing `</script>` or `<!--` can never break out of `<script type="application/json">`.
- **Input Validation:** Ticker symbols, Screener URLs, CSV uploads, and Workspace JSON files are validated against strict schemas/regexes before processing.
- **Safe External Links (`sanitizeHttpUrl`):** All user-entered or extracted source URLs are validated strictly to `http://` or `https://` schemes (blocking `javascript:` and `data:` links) both during export and at render time, and opened with `rel="noopener noreferrer"`.
- **Zero-Network Snapshot Boundary:** Exported `.html` snapshots contain zero `/api/*` endpoints, zero `fetch()` / `XMLHttpRequest` calls, zero external CDN/font requests, and zero data-mutation or export UI controls.
