# EquityPeerPace — Requirements Specification (RS)

**Document ID:** EPP-RS-001  
**Version:** 1.2  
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

### FR-03: Synchronized Multi-Pane Analytics (Expanded 8 Default Stack)
- **FR-03.1:** By default, EquityPeerPace shall render an **Expanded 8** single-column, full-width vertical stack of major fundamental and valuation panes in exact order: **Stock Price (₹)**, **Quarterly Sales / Revenue (₹ Cr)**, **Quarterly OPM / Financing Margin (%)**, **Quarterly Net Profit (₹ Cr)**, **Quarterly EPS (₹)**, **Historical P/E Ratio (x)**, **ROCE (%)**, and **Cash from Operating Activity (₹ Cr)**.
- **FR-03.2:** Users shall be able to jump directly to any pane via a compact numbered **Pane Quick-Jump Strip**, change any pane's metric across all available Screener 1st-level categories, add/remove panes (minimum 2), reorder panes via buttons or drag-and-drop, and restore the default 8-pane layout with one click (**Reset 8 Defaults**). Panes with no reported values for the active peer basket (e.g., ROCE on pure banking stocks) shall display a clear inline empty-state message.
- **FR-03.3:** Charts shall support `1Y`, `3Y`, and `5Y` timeframes, **Fair Comparison (0% Indexed)** mode, **Multi Y-Axis (Fit Peers)** mode, **+45-day Reporting Lag** alignment, Solo focus mode, interactive timeline zoom/pan, and clickable guidance overlays.

### FR-04: Side-by-Side Peer Comparison Matrix & Normalized Radar Chart
- **FR-04.1:** The Peer Matrix shall display a sortable/focusable tabular summary (Market Cap, CMP, P/E, TTM Sales, TTM OPM, TTM PAT, ROCE/ROE, Guided Sales %, Credibility).
- **FR-04.2:** Placed **side-by-side** with the table on desktop (stacked on mobile/tablet), a **Peer Strength Radar** chart shall compare active stocks across four metrics: **Revenue Growth (YoY %)**, **OPM (%)**, **Net Profit Margin (%)**, and **EPS Growth (YoY %)**.
- **FR-04.3:** Radar metrics shall be normalized to a **peer-relative 0–100 scale** across the active basket, with interactive tooltips showing both the normalized score (`0–100`) and the raw percentage figure.

### FR-05: Management Guidance Workbench, Reliability Heatmap & Guidance Drift
- **FR-05.1:** Users shall track Low / Mid / High guidance ranges (past 4 quarters and up to 3 forward fiscal years), qualitative phrase parsing (e.g., `"low double-digit"`), operational unit drivers, and Q1→Q4 revision trails.
- **FR-05.2:** Each company shall display a **4-Quarter Guidance Reliability Heatmap** using color-coded badges (`In-Range`, `Beat`, `Missed`, `Pending`, `Untracked`) summarizing how often actuals landed inside management's range.
- **FR-05.3:** A **4-Quarter Guidance Drift** multi-line chart shall plot percentage delta (`((Actual - Midpoint) / |Midpoint|) × 100`) across the last 4 reported quarters with a `0%` baseline and independent metric toggles (`Sales`, `OPM %`, `Net Profit`, `EPS`).
- **FR-05.4:** Users shall be able to extract guidance via server-side AI web search or via the **LLM Prompt & Import** workflow.

### FR-06: In-App Documentation Viewer
- **FR-06.1:** Five authoritative Markdown specifications (`RS`, `FS`, `DS`, `UM`, `TP`) shall live in `/docs` and be readable inside EquityPeerPace via a **Docs** modal accessible from the Top Bar.
- **FR-06.2:** The modal shall support tab switching, in-document search, section heading jump outline, and Copy / Download Markdown actions.

### FR-07: Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`)
- **FR-07.1:** Users shall be able to export the exact current workspace state into a single, offline-ready, zero-dependency `.html` file (`equitypeerpace-snapshot-<TICKERS>-<YYYY-MM-DD>.html`) via a **Share HTML** control.
- **FR-07.2:** The exported snapshot shall include the full analytical report: all active synchronized chart panes, Side-by-Side Peer Matrix & Peer Strength Radar, Management Guidance (4Q Reliability Heatmap, 4Q Guidance Drift Trend, Ranges/Drivers/Revision Trail Matrix, Read-Only Trail Drawer), and Screener Financial Statements (including guided forward P&L projections).
- **FR-07.3:** Recipients opening the `.html` file offline shall retain full display-only interactivity: synchronized cross-pane hover tooltips/crosshairs, peer show/hide/solo toggles, timeframe presets (`1Y`, `3Y`, `5Y`, `Max`) and zoom sliders, **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, Guidance overlay & Drift metric toggles, read-only Revision Trail drawer, and Financial Statement tabs.
- **FR-07.4:** The exported `.html` file shall strictly exclude all network/API calls, external CDN links, basket mutations (add/remove stocks or presets), pane mutations (add/remove/reorder/change metrics), data-entry forms, and file import/export controls.

---

## 4. Non-Functional Requirements

| Category | Requirement | Target / Verification |
| :--- | :--- | :--- |
| **Hosting Cost** | Zero hosted database required | Runs on low-cost Node.js hosting; all persistence is client-side IndexedDB + `.json` files |
| **Performance** | Instant reload from local cache | `< 200ms` hydration from IndexedDB on restart; zero upstream calls on cache hit |
| **Security** | Safe rendering, input validation & snapshot XSS hardening | Zero `dangerouslySetInnerHTML`, strict JSON/CSV validation, server-side API keys only, escaped JSON-in-script snapshot embedding, `http:`/`https:`-only URL validation, pure DOM/SVG rendering in exported HTML |
| **Offline Portability** | Zero-dependency shareable snapshots | Exported `.html` opens directly via `file://` with 0 external network requests and 0 console errors |
| **Responsiveness** | Desktop & mobile layout integrity | Zero horizontal viewport overflow at `1440×900` and `390×844`; accessible keyboard & ARIA controls |
| **Browser Compatibility** | Modern evergreen browsers | Graceful degradation to in-memory mode if IndexedDB is blocked in private browsing |
| **Maintainability** | Pure logic decoupled & unit-tested | Deterministic `node:test` suites covering valuation, guidance, heatmap, drift, radar, workspace I/O, and HTML snapshot export |

---

## 5. Out-of-Scope & Constraints

- **No Multi-User Cloud Sync / Paid Database:** Data resides strictly on the user's local machine (browser IndexedDB + portable `.json` files).
- **No Automated Brokerage Execution:** EquityPeerPace is an analytical research workbench and does not place trades or offer investment advice.
- **No Unattended Remote Git Push:** Source code is packaged GitHub-ready; publishing to a user's GitHub repository is performed with the user's own Git credentials or AI Studio export.
