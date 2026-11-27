# EquityPeerPace — Indian Equity Peer Comparison & Management Guidance Workbench

**EquityPeerPace** is an institutional-grade equity peer-comparison and management guidance analysis terminal for Indian listed stocks (NSE/BSE). Compare **1 to 15 peers** side-by-side across synchronized multi-pane charts, Screener.in 1st-level financial statements, 4-quarter management guidance reliability & drift tracking, and a normalized peer strength radar—with **zero-database local persistence** built in.

---

## Key Capabilities

- **Zero-Database Local Persistence (IndexedDB + Portable JSON):**
  - Automatically stores fetched stock payloads (5Y weekly prices + 6 Screener financial tables) and your active peer basket in **Browser IndexedDB** (`equitypeerpace-local-db`, with automatic one-time migration from legacy `peerpace-local-db`).
  - Reopening EquityPeerPace hydrates instantly from local browser storage without re-fetching upstream feeds.
  - Explicit **Refresh** pulls fresh market prices/financials and overwrites local cache on demand.
  - 1-click **Save JSON** / **Load JSON** exports and restores your complete workspace (stocks + active basket + guidance history) as a portable `.json` file—ideal for low-cost web hosting with $0 database fees.
- **Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`):**
  - Export your exact active workspace into a single offline-ready `.html` report (`equitypeerpace-snapshot-<TICKERS>-<YYYY-MM-DD>.html`) with zero external CDNs, zero API calls, and zero edit/fetch/export controls.
  - Recipients retain display-only interactivity offline: synchronized hover crosshairs & tooltips, `1Y`/`3Y`/`5Y`/`Max` + zoom sliders, **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, peer show/hide/solo, Peer Matrix & SVG Radar, Guidance Heatmap/Drift toggles, read-only Trail drawer, and Financial Statement tabs.
- **High-Resolution Vector PDF Chart Report (`Export PDF`):**
  - Export your current multi-pane chart view to a crisp, multi-page A4 landscape vector PDF (`EquityPeerPace_Charts_<TICKERS>_<YYYY-MM-DD>.pdf`, 2 panes per page) built directly with vector `jsPDF` primitives.
  - Preserves all applied filters (timeframe, active X-axis zoom window, 0% Indexed vs. Multi/Shared Y-Axis scale, hidden/solo peers, reporting lag), executive Page 1 filter & peer legend summary, derivation notes, latest value ribbons, and visible management guidance overlays (Mid dashed, High/Low dotted, forward shaded zone, and Beat/In-Range/Missed verdict markers).
- **Resilient Market & Fundamental Data Pipeline:**
  - 5-year weekly price waterfall (**Yahoo Finance → Moneycontrol → Groww**) plus **Historical Price CSV Upload**.
  - Screener.in 1st-level financials parser plus offline **Saved Screener HTML Import**.
- **Synchronized Multi-Pane Analytics (Sector-Adaptive 24-Metric Default Stack):**
  - Loads up to **24 full-width chart panes** by default across 7 categories (**Stock Price**, 7 **Quarterly Results**, 4 **Balance Sheet**, 2 **Cash Flows**, **Inventory Days**, 5 **Shareholding Pattern**, and 4 **Quarterly Valuation** metrics), automatically adapting bank-only (Gross/Net NPA) and non-bank-only (CWIP, Inventory Days, EV/EBITDA) metrics without duplicates, paired with a numbered **Pane Quick-Jump Strip** and **Reset Defaults**.
  - **Searchable Metric Selector & Hover Guides:** Custom indented grouped dropdown with live search filter, full keyboard navigation (`ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`/`Home`/`End`/`Enter`/`Escape`), hover/focus interpretation popups (**What**, **Peer check**, **Direction**) for every metric, and a persistent `(i)` info button on each pane.
  - **Derivation Transparency:** Derived **TTM** and **Valuation** panes display an inline **"How it's derived"** formula banner (yearly valuation duplicates removed in favor of quarterly/rolling valuation multiples).
  - **Smart Default Zoom & Analytical Modes:** Defaults the X-axis zoom window to the **last 13 quarters through next 4 quarters** (with full multi-year range available via drag, Reset, or `5Y`), alongside `1Y` / `3Y` / `5Y` windows, **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, **+45-day Reporting Lag**, Solo focus, and clickable guidance range overlays.
- **Side-by-Side Peer Matrix & Peer Strength Radar:**
  - Compares active peers in a side-by-side table + **Peer Strength Radar** across **Revenue Growth (YoY %)**, **OPM (%)**, **Net Profit Margin (%)**, and **EPS Growth (YoY %)** using peer-relative `0–100` normalization (with raw `%` tooltips).
- **Management Guidance Accountability (10 Fundamental Metrics):**
  - Tracks **10 fundamental metrics** across P&L, balance sheet, capex, and asset quality: **Higher-is-Better** (`Sales`, `OPM / NIM %`, `EBITDA`, `Net Profit`, `EPS`, `Capex`) and **Lower-is-Better** (`Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`) with direction-aware `Beat` / `In-Range` / `Missed` verdicts, revision colors, and chart overlays across matching panes (+45d lag).
  - **Direct vs. Estimated Basis & H1/H2 Mapping:** Tag every target and revision as `Direct` (explicitly stated) or `Estimated` (derived from operational drivers or half-yearly targets) with a mandatory `Derivation Basis` note, filterable via `All · Direct · Estimated`. Half-yearly targets (`H1 FYxx` / `H2 FYxx`) map cleanly onto their ending quarter (`Sep` / `Mar`) as estimated quarterly entries.
  - **Dynamic 4-Quarter Reliability Heatmap & Guidance Drift Trend:** Always displays the 4 core P&L metrics and dynamically appends any active expanded metrics (`EBITDA`, `Capex`, `Borrowings`, `Gross/Net NPA`, `Inventory Days`), plotting `((Actual - Midpoint) / |Midpoint|) × 100` with direction-aware bias classification.
  - **Structured Attribution & Non-Destructive Merge:** Records `Speaker Name`, `Designation`, and full disclosure types (`Concall`, `Presentation`, `Business Update`, `Quarterly Report`, `Annual Report`, `Exchange Filing`, `Other`), qualitative phrase auto-parsing, Q1→Q4 revision trails, AI concall extraction, and external **LLM Prompt & Import** that merges non-destructively with existing records.
- **Light / Dark Theme & Built-In Engineering Documentation:**
  - Switch between institutional Light and Dark modes from the Top Bar, and read `RS`, `FS`, `DS`, `UM`, and `TP` inside `/docs` or directly inside EquityPeerPace via **Docs**.

---

## Documentation Suite

| Document | Scope | Path |
| :--- | :--- | :--- |
| **Requirements Specification (RS)** | Business goals, personas, functional & non-functional requirements | [`docs/RS.md`](docs/RS.md) |
| **Functional Specification (FS)** | Interactive behavior across every workspace view & modal | [`docs/FS.md`](docs/FS.md) |
| **Design Specification (DS)** | Architecture, IndexedDB & JSON schemas, math formulas, design tokens | [`docs/DS.md`](docs/DS.md) |
| **User Manual (UM)** | Operator guide, local backup workflow, chart interpretation & troubleshooting | [`docs/UM.md`](docs/UM.md) |
| **Test Plan (TP)** | Unit test matrix, E2E verification cases, and release quality gates | [`docs/TP.md`](docs/TP.md) |

---

## Local Setup & Commands

### Prerequisites
- Node.js 20+ and npm

### Install & Run Locally
```bash
npm install
cp .env.example .env   # Optional: set GEMINI_API_KEY for server-side AI guidance extraction
npm run dev            # Runs Express + Vite on http://localhost:3000
```

### Run Unit Tests, Lint & Production Build
```bash
node --import tsx --test src/utils/valuation.test.ts src/utils/metricGuides.test.ts src/utils/pdfChartExport.test.ts src/utils/htmlSnapshotExport.test.ts src/utils/guidance.test.ts src/utils/localWorkspaceDb.test.ts server/screenerParser.test.ts server/yahooFinance.test.ts
npm run lint
npm run build
```

---

## Publishing to GitHub

EquityPeerPace is packaged GitHub-ready (`.gitignore`, `/docs/*.md`, `README.md`). To push to your own GitHub repository:

```bash
git init
git add .
git commit -m "Initial commit: EquityPeerPace equity peer comparison workbench"
git branch -M main
git remote add origin https://github.com/<your-username>/EquityPeerPace.git
git push -u origin main
```

---

## Low-Cost Hosting Notes

Because EquityPeerPace persists user stocks and guidance locally in **Browser IndexedDB** and portable `.json` files, it requires **no external database** (no Postgres, MongoDB, or Firebase billing). You can host the lightweight Express + Vite bundle on any free/low-cost Node.js container (Render, Railway, Fly.io, Cloud Run, or a small VPS).
