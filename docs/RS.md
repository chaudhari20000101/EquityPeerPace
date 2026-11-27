# EquityPeerPace — Requirements Specification (RS)

**Document ID:** EPP-RS-001  
**Version:** 1.4  
**Product:** EquityPeerPace — Indian Equity Peer Comparison & Management Guidance Workbench  
**Status:** Production Baseline

---

## 1. Purpose & Business Context

**EquityPeerPace** enables fundamental equity analysts, portfolio researchers, and active retail investors to compare **1 to 15 Indian listed equities (NSE/BSE)** side-by-side in a single, fast web workbench. Existing free retail tools scatter weekly price history, Screener.in financial statements, management guidance tracking, and peer strength ratios across disconnected tabs and force repeated data re-scraping on every session.

EquityPeerPace solves this by unifying multi-pane synchronized charts, Screener.in 1st-level financial statements, management guidance accountability (Reliability Heatmap + Guidance Drift + Q1→Q4 Revision Trails), and normalized Peer Strength Radar analysis—backed by **zero-database local persistence** so the application runs cleanly on low-cost web hosting with zero ongoing database fees.

---

## 2. Target User Personas

| Persona | Primary Goal | Core EquityPeerPace Workflows |
| :--- | :--- | :--- |
| **Fundamental Equity Analyst** | Compare sector peers on growth, margins, valuation multiples, and management credibility | Multi-pane Fair Comparison charts, Side-by-Side Peer Matrix + Radar, Guidance Drift & Revision Trail |
| **Long-Term Independent Investor** | Maintain a recurring watchlist without re-fetching data on every visit | Browser IndexedDB auto-cache, Save/Load Workspace `.json` snapshots, Screener financial tables |
| **Earnings-Season Researcher** | Track whether management consistently beats, meets, or misses quarterly guidance | 4-Quarter Reliability Heatmap, Actual vs. Midpoint Guidance Drift chart, AI Concall extraction & LLM Prompt Import |

---

## 3. Functional Requirements

### FR-01: Peer Basket Management & Data Acquisition
- **FR-01.1:** Users shall be able to add, remove, focus, or clear between **1 and 15** NSE/BSE stock tickers via free-text input or curated sector presets (`Value Retail`, `IT Services`, `Diagnostics`, `QSR Chains`).
- **FR-01.2:** Live upstream stock fetches shall run sequentially with polite inter-stock pacing (~1.5s) and support mid-batch cancellation and per-ticker retry.
- **FR-01.3:** Historical 5-year weekly prices shall use an automatic fallback waterfall: **Yahoo Finance → Moneycontrol → Groww**, with an on-demand **Historical Price CSV Upload** fallback when live feeds are unavailable.
- **FR-01.4:** Fundamental financial statements shall be parsed from Screener.in (1st-level rows across Quarterly Results, Profit & Loss, Balance Sheet, Cash Flows, Ratios, and Shareholding Pattern), with an offline **Saved Screener HTML Import** fallback.

### FR-02: Zero-Database Local Persistence (IndexedDB + JSON)
- **FR-02.1:** All fetched stock payloads (weekly prices, financial tables, metadata, timestamps) and the active peer basket selection shall automatically persist in **Browser IndexedDB** (`equitypeerpace-local-db`) on the user's computer, with seamless automatic one-time migration from legacy `peerpace-local-db` if present.
- **FR-02.2:** On reopening or reloading EquityPeerPace, previously fetched stocks and the active basket shall hydrate directly from IndexedDB **without issuing redundant upstream network requests**.
- **FR-02.3:** Clicking **Refresh** (global or per-ticker retry) shall explicitly fetch fresh upstream market/financial data and overwrite the corresponding IndexedDB cache entries.
- **FR-02.4:** Users shall be able to export the entire workspace (cached stocks, active basket, and guidance history) to a portable `.json` file (**Save JSON**) and restore or transfer it via **Load JSON** with strict schema validation (maintaining backward compatibility with legacy `app: "PeerPace"` JSON files).
- **FR-02.5:** Legacy management guidance stored under `peerpace:guidance:v2` or `peerlens:guidance:v2` shall migrate automatically to `equitypeerpace:guidance:v2` without data loss.

### FR-03: Synchronized Multi-Pane Analytics (Sector-Adaptive 24-Metric Default Stack)
- **FR-03.1:** By default, EquityPeerPace shall load up to **24 synchronized full-width chart panes** ordered across 7 categories: **Stock Price** (`stock_price`); **Quarterly Results** (`Sales`, `Operating Profit`, `OPM %`, `PBT`, `EPS`, `Gross NPA %`, `Net NPA %`); **Balance Sheet** (`Borrowings`, `Other Liabilities`, `CWIP`, `Other Assets`); **Cash Flows** (`Cash from Operating Activity`, `Net Cash Flow`); **Ratios** (`Inventory Days`); **Shareholding Pattern** (`Promoters %`, `FII %`, `DII %`, `Public %`, `No. of Shareholders`); and **Quarterly Valuation** (`Quarterly P/E`, `Quarterly P/B`, `Quarterly EV/EBITDA`, `Quarterly Market Cap / Sales`). The default layout shall automatically filter sector-specific metrics (omitting bank-only NPA panes for non-bank baskets and non-bank-only panes for pure bank baskets) without introducing duplicate panes.
- **FR-03.2:** Each chart pane shall feature a custom searchable, grouped, indented **Metric Selector Dropdown** supporting full keyboard navigation (`ArrowUp`/`ArrowDown`, `PageUp`/`PageDown`, `Home`/`End`, `Enter`, `Escape`) and instant hover/focus **Metric Guide Popups** (structured as **What**, **Peer check** with bank vs. non-bank nuance, and **Direction**), plus a persistent `(i)` info trigger for the active metric. Yearly valuation items shall be excluded in favor of quarterly/rolling valuation series, and all derived **TTM** and **Valuation** metrics (excluding Stock Price and direct Screener.in rows) shall display an inline **"How it's derived"** explanation banner.
- **FR-03.3:** Users shall be able to jump directly to any pane via a compact numbered **Pane Quick-Jump Strip**, add/remove panes (minimum 2), reorder panes via buttons or drag-and-drop, and restore the sector-appropriate defaults with one click (**Reset Defaults**).
- **FR-03.4:** Charts shall default their X-axis zoom selection to the **last 13 quarters through next 4 quarters** (while retaining full multi-year range access via drag, Reset, or `5Y`), and support `1Y`/`3Y`/`5Y` timeframes, **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, **+45-day Reporting Lag**, Solo focus mode, interactive zoom/pan, and clickable Low/Mid/High guidance overlays.

### FR-04: Side-by-Side Peer Comparison Matrix & Normalized Radar Chart
- **FR-04.1:** The Peer Matrix shall display a sortable/focusable tabular summary (Market Cap, CMP, P/E, TTM Sales, TTM OPM, TTM PAT, ROCE/ROE, Guided Sales %, Credibility).
- **FR-04.2:** Placed **side-by-side** with the table on desktop (stacked on mobile/tablet), a **Peer Strength Radar** chart shall compare active stocks across four metrics: **Revenue Growth (YoY %)**, **OPM (%)**, **Net Profit Margin (%)**, and **EPS Growth (YoY %)**.
- **FR-04.3:** Radar metrics shall be normalized to a **peer-relative 0–100 scale** across the active basket, with interactive tooltips showing both the normalized score (`0–100`) and the raw percentage figure.

### FR-05: Management Guidance Workbench, Reliability Heatmap & Guidance Drift
- **FR-05.1 (10 Fundamental Metrics & Direction-Aware Scoring):** Users shall track Low / Mid / High guidance ranges (past 4 quarters and up to 3 forward fiscal years) across **10 fundamental parameters**: six higher-is-better metrics (`Sales / Revenue`, `OPM / NIM %`, `EBITDA`, `Net Profit (PAT)`, `EPS`, `Capex`) and four lower-is-better metrics (`Borrowings / Debt`, `Gross NPA %`, `Net NPA %`, `Inventory Days`, supporting a `'days'` unit type). Promise-vs-Delivery verdicts (`Beat`, `In-Range`, `Missed`), drift bias (`Conservative` vs. `Aggressive`), and revision colors (`Raised` vs. `Lowered`) shall automatically invert for lower-is-better metrics.
- **FR-05.2 (Direct vs. Estimated Basis & H1/H2 Ending-Quarter Mapping):** Every guidance entry and revision shall carry a structured `guidanceBasis` (`direct` vs. `estimated`) and an explicit `derivationBasis` rationale whenever estimated/derived from unit drivers or analyst assumptions, with an `All · Direct · Estimated` filter in the Ranges table and inline cues in chart tooltips, heatmap cells, drift tooltips, and the Trail Drawer. Half-yearly targets (`H1 FYxx` / `H2 FYxx`) shall not introduce a separate cadence; instead, they shall normalize onto their ending quarter (`Sep` / `Mar`) as estimated quarterly entries with a derivation note, plotted with the +45-day reporting lag.
- **FR-05.3 (Structured Speaker Attribution & Official Source Types):** Every revision and unit driver shall support structured `speakerName` and `speakerDesignation` fields (with backward-compatible parsing of legacy combined `speaker` strings) and seven disclosure source types: `Concall`, `Presentation`, `Business Update`, `Quarterly Report`, `Annual Report`, `Exchange Filing`, and `Other`.
- **FR-05.4 (Dynamic 4-Quarter Reliability Heatmap & Drift Trend):** Each company shall display a **4-Quarter Guidance Reliability Heatmap** (`In-Range`, `Beat`, `Missed`, `Untracked`) and a **4-Quarter Guidance Drift** multi-line chart (`((Actual - Midpoint) / |Midpoint|) × 100` around a `0%` baseline). Both views shall always display the 4 core P&L rows (`Sales`, `OPM %`, `Net Profit`, `EPS`) and dynamically append any of the 6 expanded metrics once entries exist for that peer.
- **FR-05.5 (AI Extraction, LLM Prompt & Non-Destructive Merge):** Users shall be able to extract guidance via server-side AI web search or via the **LLM Prompt & Import** workflow covering all 10 metrics, Direct/Estimated basis, and structured speaker attribution. Both re-scanning and external JSON import shall merge **non-destructively** with existing manual entries, derivation notes, and Q1→Q4 revision trails.
- **FR-05.6 (Expanded Chart Overlays):** Fundamental chart overlays (dashed Mid, dotted Low/High, clickable markers with +45-day lag) shall plot across all matching metric panes (`Sales`, `OPM`, `EBITDA/Operating Profit`, `Net Profit`, `EPS`, `Capex/CWIP`, `Borrowings`, `Gross NPA %`, `Net NPA %`, and `Inventory Days`), while `Stock Price` remains strictly unguided.

### FR-06: In-App Documentation Viewer
- **FR-06.1:** Five authoritative Markdown specifications (`RS`, `FS`, `DS`, `UM`, `TP`) shall live in `/docs` and be readable inside EquityPeerPace via a **Docs** modal accessible from the Top Bar.
- **FR-06.2:** The modal shall support tab switching, in-document search, section heading jump outline, and Copy / Download Markdown actions.

### FR-07: Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`)
- **FR-07.1:** Users shall be able to export the exact current workspace state into a single, offline-ready, zero-dependency `.html` file (`equitypeerpace-snapshot-<TICKERS>-<YYYY-MM-DD>.html`) via a **Share HTML** control.
- **FR-07.2:** The exported snapshot shall include the full analytical report: all active synchronized chart panes, Side-by-Side Peer Matrix & Peer Strength Radar, Management Guidance (dynamic 10-metric 4Q Reliability Heatmap & 4Q Guidance Drift Trend, Direct/Estimated basis & derivation notes, structured speaker/source attribution, Ranges/Drivers/Revision Trail Matrix, Read-Only Trail Drawer), and Screener Financial Statements (including guided forward P&L projections).
- **FR-07.3:** Recipients opening the `.html` file offline shall retain full display-only interactivity: synchronized cross-pane hover tooltips/crosshairs, peer show/hide/solo toggles, timeframe presets (`1Y`, `3Y`, `5Y`, `Max`) and zoom sliders, **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, Guidance overlay & Drift metric toggles, read-only Revision Trail drawer, and Financial Statement tabs.
- **FR-07.4:** The exported `.html` file shall strictly exclude all network/API calls, external CDN links, basket mutations (add/remove stocks or presets), pane mutations (add/remove/reorder/change metrics), data-entry forms, and file import/export controls.

### FR-08: High-Resolution Vector PDF Chart Export (`Export PDF`) & Theme Support
- **FR-08.1:** Users shall be able to export the current multi-pane chart view into a high-resolution, vector multi-page **A4 Landscape PDF** (`EquityPeerPace_Charts_<TICKERS>_<YYYY-MM-DD>.pdf`, 2 panes per page) directly in the browser without `window.open` popups or raster blur.
- **FR-08.2:** Exported PDF reports shall faithfully capture all active filters (timeframe, exact zoomed date range, 0% Indexed vs. Multi Y-Axis vs. Shared Y-Axis scale, hidden/solo peers, reporting lag), Page 1 executive summary & color-coded peer legend, inline derivation notes on derived panes, latest value ribbons, and visible management guidance overlays (Mid dashed, High/Low dotted, forward shaded zone, and Beat/In-Range/Missed markers).
- **FR-08.3:** EquityPeerPace shall provide a persistent **Light / Dark** theme toggle in the Top Bar covering all charts, tables, radar, modals, and metric guide popups.

---

## 4. Non-Functional Requirements

| Category | Requirement | Target / Verification |
| :--- | :--- | :--- |
| **Hosting Cost** | Zero hosted database required | Runs on low-cost Node.js hosting; all persistence is client-side IndexedDB + `.json` files |
| **Performance** | Instant reload from local cache & fast PDF generation | `< 200ms` hydration from IndexedDB on restart; vector multi-pane PDF generation completes client-side without freezing UI |
| **Security** | Safe rendering, input validation & snapshot XSS hardening | Zero `dangerouslySetInnerHTML`, strict JSON/CSV validation, server-side API keys only, escaped JSON-in-script snapshot embedding, `http:`/`https:`-only URL validation, pure DOM/SVG rendering in exported HTML |
| **Offline Portability** | Zero-dependency shareable snapshots & print-ready PDFs | Exported `.html` opens directly via `file://` with 0 network requests; exported `.pdf` uses vector primitives and WinAnsi-safe text |
| **Responsiveness & Accessibility** | Desktop/mobile integrity & full keyboard support | Zero horizontal viewport overflow at `1440×900` and `390×844`; full keyboard navigation in searchable metric selectors |
| **Browser Compatibility** | Modern evergreen browsers | Graceful degradation to in-memory mode if IndexedDB is blocked in private browsing |
| **Maintainability** | Pure logic decoupled & unit-tested | Deterministic `node:test` suites covering valuation, metric guides & keyboard navigation, PDF export, HTML snapshot export, guidance/heatmap/drift, radar, workspace I/O, and server parsers |

---

## 5. Out-of-Scope & Constraints

- **No Multi-User Cloud Sync / Paid Database:** Data resides strictly on the user's local machine (browser IndexedDB + portable `.json` files).
- **No Automated Brokerage Execution:** EquityPeerPace is an analytical research workbench and does not place trades or offer investment advice.
- **No Unattended Remote Git Push:** Source code is packaged GitHub-ready; publishing to a user's GitHub repository is performed with the user's own Git credentials or AI Studio export.
