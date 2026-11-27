# EquityPeerPace — User Manual (UM)

**Document ID:** EPP-UM-001  
**Version:** 1.4  
**Product:** EquityPeerPace — Indian Equity Peer Comparison Workbench

---

## 1. Quick Start

1. Open **EquityPeerPace** in your browser. On your first visit, EquityPeerPace loads the default **Value Retail** peer basket (`TRENT`, `V2RETAIL`, `VMART`, `STYLEBAAZA`) and automatically caches every fetched company into your browser's local **IndexedDB**.
2. On future visits—even after closing the browser tab or restarting your computer—EquityPeerPace reloads your saved basket immediately from local storage **without re-fetching** upstream data.
3. Use the **Light / Dark** toggle in the Top Bar to switch visual themes, and click **Docs** anytime to reopen this manual or inspect the engineering specifications.

---

## 2. Managing Your Peer Basket & Local Storage

### Adding & Switching Stocks
- **Add Tickers:** Type 1 to 15 NSE/BSE symbols (comma or space separated, e.g., `TCS, INFY, HCLTECH`) and click **Add Stock**. Tickers already saved in your local IndexedDB load instantaneously; unseen tickers fetch live from Screener.in and weekly price feeds.
- **Sector Presets:** Switch rapidly between curated peer groups (`Value Retail`, `IT Services`, `Diagnostics`, `QSR Chains`).
- **Focus a Company:** Click any ticker chip in the active basket, any row in the Peer Matrix, or any Radar legend item to highlight that stock across all charts and open its Screener statements.

### Updating Cached Data (`Refresh`)
- When earnings results, market prices, or corporate news change, click **Refresh** in the top toolbar to pull fresh upstream data and overwrite your local IndexedDB cache.
- Check the inline cache status indicator (e.g., `Saved locally (4 stocks) · 5m ago`) on the right side of the Active Basket row to see when your data was last saved.

### Backing Up, Printing & Sharing Workspaces (`Save JSON` / `Load JSON` / `Share HTML` / `Export PDF`)
- **Save JSON:** Downloads a complete `equitypeerpace-workspace-YYYY-MM-DD.json` snapshot containing all cached stock data, your active basket order, and your entire management guidance history.
- **Load JSON:** Restores a previously saved `.json` snapshot into IndexedDB and guidance storage—ideal for transferring your research between browsers or computers with zero database account required.
- **Share HTML (Read-Only Interactive Report):** Downloads a single offline-ready `.html` file (`equitypeerpace-snapshot-<TICKERS>-<YYYY-MM-DD>.html`) containing your current charts, Peer Matrix & Radar, Management Guidance, and Financial Statements. Anyone can double-click it in a browser without internet access to hover tooltips, zoom timelines, toggle Fair Comparison or Multi Y-Axis, and inspect revision trails—with zero ability to fetch data, edit peers/panes, enter guidance, or re-export.
- **Export PDF (High-Resolution Vector Report):** Click **Export PDF** in the Multi-Pane Charts header to download a crisp, print-ready multi-page A4 landscape PDF (`EquityPeerPace_Charts_<TICKERS>_<YYYY-MM-DD>.pdf`, 2 charts per page). Every active filter (timeframe, zoomed date window, 0% Indexed vs. Multi/Shared Y-Axis, hidden/solo peers, reporting lag), derivation note, latest peer readout, and visible management guidance overlay (Mid/High/Low bands, forward shaded zone, verdict markers) is captured cleanly as vector graphics.

### Offline Fallbacks (`Import HTML` & `Price CSV`)
- **Import HTML:** If Screener.in rate-limits live requests, save the company's Screener page (`Ctrl+S` / `Cmd+S`) as `.html` and upload it via **Import HTML**.
- **Price CSV:** If live weekly price feeds are unavailable for a stock, click **Price CSV** (or the inline amber recovery button) to upload a historical price CSV from NSE, Yahoo Finance, Investing.com, or TradingView.

---

## 3. Reading the Multi-Pane Charts

- **Sector-Adaptive 24-Metric Default Stack:** EquityPeerPace opens with up to **24 synchronized charts** covering **Stock Price**, **Quarterly Results** (`Sales`, `Operating Profit`, `OPM %`, `PBT`, `EPS`, `Gross NPA %`, `Net NPA %`), **Balance Sheet** (`Borrowings`, `Other Liabilities`, `CWIP`, `Other Assets`), **Cash Flows** (`Cash from Operating Activity`, `Net Cash Flow`), **Ratios** (`Inventory Days`), **Shareholding Pattern** (`Promoters`, `FII`, `DII`, `Public`, `No. of Shareholders`), and **Quarterly Valuation** (`Quarterly P/E`, `Quarterly P/B`, `Quarterly EV/EBITDA`, `Quarterly Market Cap / Sales`). Sector-specific metrics automatically adapt between non-banks and banks without duplicates. Use the numbered **Panes** quick-jump strip above the charts to scroll directly to any pane, or click **Reset Defaults** anytime to restore the default stack.
- **Searchable Metric Selector, Hover Guides & Keyboard Shortcuts:**
  - Click any pane's metric dropdown to open the grouped, indented selector and type into the top search box to filter metrics instantly.
  - Navigate the list without leaving the keyboard using `↑`/`↓` (move highlight), `PageUp`/`PageDown` (jump 6 items), `Home`/`End`, `Enter` (select), and `Escape` (close).
  - Hover over or keyboard-highlight any dropdown item to view a compact **Metric Guide Popup** explaining **What** it measures, a **Peer check** tip (including bank vs. non-bank nuance), and **Direction** (what rising vs. falling usually implies). Click the **`(i)` icon** beside any pane's selected metric to view its guide anytime.
- **How Derived Metrics Are Calculated:** Whenever you select a calculated **TTM** or **Valuation** metric (anything computed rather than read directly from Screener.in tables, excluding Stock Price), an inline **"How it's derived"** banner appears directly inside that pane header so you can verify the exact formula and lag behavior.
- **Default Zoom Window (Last 13Q → Next 4Q) & Timeframe:** Charts open zoomed to the **last 13 quarters through the next 4 quarters** so recent momentum and near-term guidance fill the plot area cleanly. Drag the timeline zoom handles, click **Reset**, or switch between `1Y`, `3Y`, and `5Y` to inspect earlier history or longer 3-year forward guidance.
- **Fair Comparison (0% Indexed):** Re-bases all stocks to `0%` at the left edge of the active zoomed window so you can compare relative compounding regardless of share price or company size.
- **Multi Y-Axis (Fit Peers):** Gives each stock its own Y-axis scale so absolute figures for large-caps and small-caps remain readable on the same chart.
- **Reporting Lag (+45d):** Shifts quarterly financial points forward by 45 days so price movements align with actual earnings announcement dates.
- **Customize Panes:** Add panes via **Add Chart Pane**, remove panes, or reorder panes via buttons or drag-and-drop.

---

## 4. Using the Side-by-Side Peer Matrix & Peer Strength Radar

- **Left Panel (Peer Matrix Table):** Compares Market Cap, CMP, P/E, TTM Sales, TTM OPM, TTM PAT, ROCE/ROE, Guided Sales %, and Management Credibility side-by-side.
- **Right Panel (Peer Strength Radar):** Plots each active stock across four peer-normalized (`0–100`) dimensions:
  - **Rev Growth:** Trailing YoY Revenue Growth (%)
  - **OPM %:** TTM Operating Profit Margin (%)
  - **NPM %:** TTM Net Profit Margin (%)
  - **EPS Growth:** Trailing YoY EPS Growth (%)
- **How to Interpret Scores:** A score of `100` means that stock leads the current peer basket on that metric; `0` means it is lowest in the current basket. Hover over any axis to inspect both the `0–100` score and the **exact underlying percentage** for every company.
- **Single-Stock Note:** When only one stock is active (or all peers tie on a metric), the radar displays a neutral `50` baseline until you add peers for relative comparison.

---

## 5. Tracking Management Guidance, Reliability & Drift

### 10 Fundamental Metrics & Direction-Aware Verdicts
- Track guidance across **10 fundamental metrics** grouped in the **Add Range** dropdown:
  - **P&L Metrics (Higher-is-Better):** `Sales / Revenue`, `OPM / NIM %`, `EBITDA`, `Net Profit (PAT)`, `EPS`.
  - **Balance Sheet, Capex & Asset Quality:** `Capex` (higher-is-better) plus four **lower-is-better** risk/efficiency metrics: `Borrowings / Debt`, `Gross NPA %`, `Net NPA %`, and `Inventory Days`.
- For lower-is-better metrics, actuals **below** management's range count as a **Beat**, actuals **above** range count as **Missed**, and downward revisions (`↓ Lowered`) are treated as favorable improvements.
- Matching fundamental chart panes automatically display dashed Mid and dotted Low/High guidance overlays (with +45-day lag) alongside `Estimated` cues, derivation rationale, and speaker/source attribution in tooltips.

### Direct vs. Estimated Basis & H1/H2 Mapping
- Tag every entry or revision as **Direct** (explicitly quoted by management) or **Estimated / Derived** (inferred from operational drivers, store math, or half-yearly commentary). When **Estimated** is selected, record your calculation in **Derivation Basis** so the rationale appears directly in the Ranges table, Trail Drawer, chart tooltips, and exported HTML snapshots.
- Use the **`All · Direct · Estimated`** segmented filter above the Ranges table to isolate management-stated targets from derived analyst estimates.
- **Half-Yearly Targets (`H1 FY26` / `H2 FY27E`):** Enter `H1 FYxx` or `H2 FYxx` directly—EquityPeerPace automatically maps it onto its ending quarter (`Sep` for H1, `Mar` for H2), marks it **Estimated**, and records the half-year mapping in the derivation note.

### Dynamic 4-Quarter Reliability Heatmap & Guidance Drift Chart
- **Top Cards & Heatmap:** Every stock displays a 4-quarter badge strip (`In-Range` blue, `Beat` emerald, `Missed` crimson). The detailed heatmap always shows the 4 core P&L rows (`Sales`, `OPM %`, `Net Profit`, `EPS`) and **automatically adds rows** for any expanded metric (`EBITDA`, `Capex`, `Borrowings`, `Gross/Net NPA`, `Inventory Days`) once entries exist. Estimated cells show an `Est.` cue.
- **4-Quarter Guidance Drift Chart:** Plots percentage gap between **Actual Reported** results and **Management's Guidance Midpoint** around a `0%` baseline. Positive drift indicates conservative beats on P&L/Capex metrics, while negative drift indicates favorable beats on Debt, NPA, and Inventory Days. Toggle individual active metrics on or off above the chart.

### Logging, Attributing & Non-Destructively Merging Guidance
- Record **Speaker Name** (e.g., `P. Venkatesalu`), **Designation** (e.g., `MD & CEO`), and exact disclosure source (`Concall`, `Presentation`, `Business Update`, `Quarterly Report`, `Annual Report`, `Exchange Filing`, `Other`) on every entry, revision, and unit driver.
- Click **Extract Guidance** (Top Bar) or **Re-scan Concalls** (Company Workbench) for automated AI search extraction, or click **LLM Prompt & Import** to paste a tailored research prompt into ChatGPT, Perplexity, Claude, or Gemini and import the JSON back.
- Both AI re-scans and external JSON imports **merge non-destructively** with your existing records, preserving manual entries, derivation rationales, and prior Q1→Q4 revision trails.

---

## 6. Troubleshooting

| Symptom | Cause | Resolution |
| :--- | :--- | :--- |
| Stock data looks stale after earnings | Local IndexedDB serves cached snapshot | Click **Refresh** to fetch live updates and overwrite cache |
| Screener.in returns HTTP 429 rate-limit | Upstream temporary throttling | Wait ~30 seconds and click **Retry**, or use **Import HTML** |
| Weekly prices unavailable for a small-cap | Yahoo/Moneycontrol/Groww symbol mismatch | Click **Price CSV** and upload historical closes |
| Guidance Drift chart is empty | No past-4Q quarterly guidance entries logged yet | Click **Log `<Quarter>` Guidance** or run **LLM Prompt & Import** |
| Moving research to another computer | IndexedDB is stored per browser profile | Click **Save JSON** on machine A, then **Load JSON** on machine B |
| Recipient of shared `.html` asks how to add stocks or refresh data | **Share HTML** creates a frozen read-only report by design | Send a **Save JSON** file instead if the recipient needs an editable EquityPeerPace workspace |
| Some default panes differ between retail and banking baskets | Sector-adaptive defaults automatically hide bank-only (`Gross/Net NPA`) or non-bank-only (`CWIP`, `Inventory Days`, `EV/EBITDA`) metrics when unreported | Add or switch any pane via the searchable metric selector, or click **Reset Defaults** to restore sector defaults |
| Want to see forward guidance beyond 4 quarters | Default zoom focuses on the last 13 quarters through next 4 quarters for clarity | Drag the right zoom-bar handle outward or click **Reset** on the timeline zoom bar to extend to the full forward horizon |
| Entered an `H1 FY26` or `H2 FY26` target and see `Sep 2025` / `Mar 2026` | Half-yearly guidance is mapped onto its ending quarter as an estimated entry for clean chart alignment | Review the auto-recorded `Basis:` note in the Ranges table or Trail Drawer; adjust the estimated ending-quarter range anytime |
