# EquityPeerPace — User Manual (UM)

**Document ID:** EPP-UM-001  
**Version:** 5.5  
**Product:** EquityPeerPace — Indian Equity Peer Comparison Workbench

---

## 1. Quick Start & Guest vs. Signed-In Access

1. Open **EquityPeerPace** in your browser. Nothing is scraped automatically on load—instead, the **Peer Study Launcher** opens immediately as **Guest Mode (`Guest · Sign In`)** using already-fetched stocks from your shared **SQLite / Turso DB** and local **IndexedDB**.
2. Choose any saved list under **My Peer Lists**, reopen a recent session from the **Recent Studies** strip (remembers up to 8 studies locally with 1-click reopen, remove, or **Clear**), browse shared baskets in **Public Community Gallery**, pick combinations directly from the **Shared Cached Stocks** table (**Open Instant**), launch a cached **Starter Sector Template**, or click **Screener Market** to build a basket from ~188 Screener.in industries.
3. Click **Home** in the Top Bar (or click the **EquityPeerPace** brand logo, or **Home** inside any modal header) at any time to close open modals and return directly to the Landing Page. Click **Notes** to open the cross-basket **Notes & Buy-Zone Hub** (live emerald Buy-Zone or blue note badge, **research tags** with suggested chips and tag filtering, inline **Conviction / Stance** quick edits, **bulk selection tools** to add/remove tags, set conviction/stance, **Study (N)**, or **Clear (N)** across multiple stocks at once, **Study Filtered (N)** launch, CSV/PDF export), or click **Screener** to switch between **Guidance** and **Fundamentals** (URL-synced `?view=screener&screener=fundamentals`, featuring one-click **Value / Quality / Growth / Dividend** strategy presets, **Div Yld**, **EV/EBITDA**, **OPM**, **3Y Rev/PAT CAGR**, two-row unclipped toolbar, extended custom ranges, and **inline zero-match tips** showing blocking filters with 1-click **Remove** and **Reset all filters**), launch filtered **Study (N)** baskets, export formula-safe **CSV**, or jump into **Add to Notes**. Use **Copy Link** inside any study to share exact tickers, active Matrix tab, focal stock, timeframe (`tf`), Fair Comparison (`fair`), Multi Y-Axis (`multiy`), and Reporting Lag (`lag`) settings—or **Share HTML** to download a self-contained offline report containing all 8 interactive Peer Matrix tabs, a **Dark/Light** theme toggle, and clean **print formatting**. On mobile phones, use the sticky bottom bar to switch between **Home**, **Screener**, and **Notes** (or **Home**, **Charts**, **Matrix**, and **Notes** inside an active study).
4. Click **Guest · Sign In** (or **Sign in with Google**) whenever you want to request new uncached stock fetches, send bug reports/feature requests/messages to Admin, upvote roadmap items, sync personal peer lists across devices, or clone community lists. Clicking **Sign Out** (or **Lock Admin Session**) automatically signs you out and returns you to the Landing Page.
5. Use the **Light / Dark** toggle anytime, press **`?`** (or click the **Keyboard** icon / **`Shortcuts (?)`** footer link) to open the **Keyboard Shortcuts** reference modal, and click **Docs** in the Top Bar to reopen this manual or read the technical specifications. Inside an active study, press **`1`–`4`** to jump between **Charts**, **Peer Matrix**, **Guidance**, and **Financials**, use **`←` / `→` / `Home` / `End`** across **Chart timeframe** (`1Y`/`3Y`/`5Y`), timeline zoom sliders, Peer Matrix, Guidance, Financial Statements, Feedback, Docs, and Gallery tabs, and press **`Enter` / `Space`** on table rows to focus or select a stock.

---

## 2. Study Launcher, Google Sign-In & Screener Market Discovery

### My Peer Lists (Scalable 250+ Group Directory), Public Gallery & Shared Cached Stocks
- **My Peer Lists & Large Peer Group Directory:** Create single-stock or multi-stock peer groups (no maximum stock limit; list names up to 140 characters and sector tags up to 100 characters) via **New Custom List** or **Save List**. When your workspace contains dozens or hundreds of peer groups (e.g., 250+ NSE sector groups):
  - **Table & Cards Views:** Lists automatically switch to a compact paginated **Table** view (`25` per page) once you have more than 12 groups, with a 1-click toggle back to **Cards** view.
  - **Left Sector Sidebar & A–Z Jump Bar:** Click any sector in the left rail (with live group counts and a sector filter box) or tap a letter in the **A–Z** bar to jump straight to a sub-industry.
  - **Instant Multi-Field Search (`/`):** Press `/` anywhere on the launcher to search by peer group name, sector, notes, ticker symbol, or company name, and refine by **Cache Readiness** (`All`, `Ready Instant`, `Partial`, `Uncached`, `Pinned`, `Public`/`Private`).
  - **Quick Switcher (`Peer Lists (N)`):** From the top control bar inside any active study, click **`Peer Lists (N)`** to search across all saved groups, toggle **`Ready instant only`**, and navigate with `↑` / `↓` + `Enter`.
  - **Cloud Sync & Privacy:** Choose **Public** (visible in the Community Gallery under your display name) or **Private** (visible strictly to your signed-in Google account), pin favorites, edit inline, or click **Sync Local Lists to Cloud** after signing in.
- **Public Community Gallery:** Search curated lists published by other users using the same scalable directory controls, check how many tickers are already cached (`X/Y cached`), click **Clone** to copy a list to your workspace, or open it immediately in study mode.
- **Shared Cached Stocks:** Search any stock already stored in the shared DB, check **1 or more** tickers (no upper limit), and click **Open Instant** as a Guest or signed-in user with zero external scraping.

### Discovering Peers via Screener Market
1. Click **Screener Market** in the toolbar or launcher to view ~188 Screener.in industries sorted by Total Market Cap, ROCE %, Sales Growth %, Median P/E, 1Y Return, or Company Count.
2. Click any industry to inspect its constituent companies. Click any numeric column header (`CMP`, `P/E`, `Mar Cap`, `ROCE %`, `Qtr Profit Var`, etc.) to sort, apply **Min/Max Range Filters** or quick Market Cap filters (`>= 500 Cr`, `>= 1,000 Cr`, `>= 5,000 Cr`), and check **1 or more** stocks (the selection tray scrolls cleanly for large baskets with no maximum cap).
3. Click **Save & Study** to save the peer list and launch immediately—or use **Import Industry HTML** if Screener.in throttles live requests.

---

## 3. Managing Your Basket, Admin Refetches & Backups

### Adding Tickers & Opening Cached Studies
- **Add Tickers:** Type **1 or more** NSE/BSE symbols (comma or space separated, e.g., `TRENT` for a single-stock deep dive or `TRENT, DMART, TCS, ...` for a large sector basket—with no maximum cap) and click **Add Stock**. When a basket exceeds 12 tickers, the ticker chip bar scrolls cleanly in place. Tickers already in the shared DB or local IndexedDB open instantaneously; missing tickers queue on demand (requires Admin unlock for live upstream fetches).
- **Focus a Company:** Click any ticker chip in the active basket, any row in the Peer Matrix, any Radar chip, or any cell/label in the D3 Correlation Matrix to highlight that stock across all sections and open its Screener statements.

### Admin Unlock & Granular Refetches (`Fundamentals` / `Prices` / `Guidance` / `All`)
- Live scraping from Screener.in, price feeds, and Gemini concall search is protected by **Admin** access to prevent accidental rate limits:
  - Click **Setup Admin / Admin** in the Top Bar to unlock via **Verified Workspace Google Account** or **Admin Password** (`ADMIN_PASSCODE` or first-run setup).
  - Once unlocked, use the per-basket controls on the bottom-right of the control bar:
    - **Refetch Fundamentals:** Updates Screener.in financial tables without overwriting cached weekly prices.
    - **Refetch Prices:** Refreshes 5Y weekly prices (**Yahoo Finance → Moneycontrol → Groww**) without re-scraping Screener.
    - **Refetch Guidance:** Archives previous AI guidance into **Snapshot History** and re-scans concalls while keeping all manual/document entries intact.
    - **Refetch All:** Updates both fundamentals and weekly prices sequentially.
  - Check the inline readout beside the buttons (`TRENT: Fund 28 Nov · Prices 28 Nov · Guid 26 Nov`) to see exact fetch dates per domain, or click **Sync Local (N) → DB** to upload existing local browser stocks into the shared database with zero scraping.

### Backing Up, Printing & Sharing (`Copy Link` / `Save JSON` / `Load JSON` / `Share HTML` / `Export PDF`)
- **Copy Link (Shareable Study URL):** Click **Copy Link** in the active basket toolbar to copy the exact browser link (`?tickers=...&tab=...&focal=...`) encoding your current stocks, active Peer Matrix tab, and focal company. Opening that URL directly restores the full study view immediately; clicking **Home** clears the URL query string back to the launcher.
- **Save JSON / Load JSON:** Exports or restores a complete `.json` snapshot (cached stocks, active basket, guidance history, and saved peer lists) portable across browsers or machines.
- **Share HTML (Read-Only Interactive Report):** Downloads a zero-dependency offline `.html` snapshot with synchronized hover crosshairs, zoom sliders, Fair Comparison, Multi Y-Axis, Peer Matrix & Radar summary, Guidance Heatmap/Drift toggles, read-only Trail drawer, and Financial Statement tabs.
- **Export PDF (Vector Multi-Page Report):** Downloads a crisp A4 landscape vector PDF (`EquityPeerPace_Charts_<TICKERS>_<YYYY-MM-DD>.pdf`, 2 panes per page) preserving active filters, derivation notes, latest values, and guidance overlays.

### Offline Fallbacks (`Import HTML` & `Price CSV`)
- **Import HTML:** Upload saved Screener.in company `.html` pages (`Ctrl+S` / `Cmd+S`) anytime without needing Admin unlock or live scraping.
- **Price CSV:** Upload historical close CSV files from NSE, Yahoo Finance, Investing.com, or TradingView whenever live weekly price feeds are unavailable.

---

## 4. Reading the Multi-Pane Charts & Navigating Sections

- **Quick Section Jump Bar & Collapsible Panels:** Use the sticky jump bar directly below the Top Bar to hop straight to **Charts**, **Peer Matrix**, **Guidance**, or **Financials** (automatically expanding collapsed sections). Use **Expand All / Collapse All** to declutter long sessions; collapse preferences persist locally.
- **Sector-Adaptive 24-Metric Default Stack:** Opens with up to **24 synchronized charts** across **Stock Price**, **Quarterly Results** (`Sales`, `Operating Profit`, `OPM %`, `PBT`, `EPS`, `Gross/Net NPA %`), **Balance Sheet**, **Cash Flows**, **Ratios** (`Inventory Days`), **Shareholding Pattern**, and **Quarterly Valuation** (`Quarterly P/E`, `P/B`, `EV/EBITDA`, `Market Cap / Sales`). Use the numbered **Panes** strip to jump anywhere, minimize/expand individual panes, or click **Reset Defaults**.
- **Historical Valuation Bands (`Bands: On/Off`):** Toggle **`Bands`** to overlay **Median (`P50`)**, **`+1σ`**, and **`-1σ`** reference lines plus a summary strip (`Curr`, `Med`, `-1σ`, `+1σ`, `Z-score`) on supported historical and forward valuation panes.
- **Custom Formula Ratios (`Custom Ratio`) & Saved Layouts (`Layouts`):** Click **`Custom Ratio`** to define sandboxed arithmetic formulas using templates or built-in metric chips with live peer previews, then pick them under **Custom Ratios** in any dropdown. Use **`Layouts`** to apply built-in institutional presets (**Valuation vs. Growth**, **Cash & Capital Efficiency**, **Valuation Multiples & Debt**) or save your own layout locally.
- **Inline Events (`Events: On/Off`):** Toggle **`Events`** to show dashed vertical markers for earnings releases and guidance revisions (`↑`, `↓`, `↔`, `→`) and inspect full details inside chart tooltips.
- **Searchable Metric Selector & Hover Guides:** Open any pane's metric dropdown to search metrics, navigate with keyboard arrows (`↑`/`↓`/`PageUp`/`PageDown`/`Home`/`End`/`Enter`), and inspect the **What / Peer check / Direction** popup or **`(i)`** button. Derived TTM and Valuation panes display inline **"How it's derived"** banners.
- **Default Zoom (Last 13Q → Next 4Q) & Analytical Toggles:** Drag zoom handles or switch `1Y`/`3Y`/`5Y`, **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, and **Reporting Lag (+45d)**. Signed-in users sync pane layouts and toggles automatically across devices.
- **EPS CAGR Comparison (3Y vs. 5Y) Pane:** Click **`EPS CAGR (3Y/5Y)`** in the pane jump strip to compare 3-year and 5-year EPS CAGR side-by-side with basket median lines/badges. Sort by **Basket**, **3Y CAGR ↓**, **5Y CAGR ↓**, or **Acceleration ↓**, click any bar or summary table row to focus that peer across the workspace, minimize when not needed, or click **CSV** to download the table.
- **Revenue & PAT CAGR Comparison (3Y vs. 5Y) Pane:** Click **`Rev / PAT (3Y/5Y)`** in the pane jump strip to compare 3-year and 5-year **Revenue** or **PAT** CAGR side-by-side with basket median lines/badges (automatically handling bank `Interest Earned` rows). Switch between **Revenue** and **PAT**, sort by **Basket**, **3Y CAGR ↓**, **5Y CAGR ↓**, or **Acceleration ↓**, click any bar or summary table row to focus that peer, minimize when not needed, or click **CSV** to download the table.

- **Shareholding Pattern (Promoters & FII/DII) Trend Pane:** Click **`Shareholding`** in the pane jump strip to track quarterly ownership shifts across your peer basket. Switch between **Peer Trend** (comparing **Promoters %**, **FIIs %**, **DIIs %**, or combined **FII + DII %**) and **Composition** (full ownership breakdown for the focused stock), review 1-quarter and 1-year percentage-point (`pp`) deltas in the summary table, minimize when not needed, or click **CSV** to export.

---

## 5. Side-by-Side Peer Matrix, Relative Valuation, Cash & WC, Scenarios, Thesis Memo & D3 Correlation

The **Side-by-Side Peer Matrix** section (`#comparison`) opens with a compact **Valuation Percentile Strip** (when 2+ peers are loaded) directly above **eight synchronized tabs** plus global toolbar tools. The strip highlights your focused stock's percentile standing across **P/E**, **EV/EBITDA**, **Fwd P/E**, **Fwd EV/EB**, **OPM**, and **ROCE** (`Cheap`, `Rich`, `Strong`, `Lagging`, or `Mid`)—click any chip to jump straight to the matching analysis tab.

### Tab 1: `Metrics & Radar`
- **Left Panel (Metrics Table) + `Heatmap` Toggle:** Compares Market Cap, CMP, P/E, TTM Sales, TTM OPM, TTM PAT, ROCE/ROE, Guided Sales %, and Management Credibility—displaying inline conviction badges (`H`/`M`/`L`/`W`) beside tickers when set in **Thesis & Memo**. Click **`Heatmap`** (with 2+ peers) to shade cells across 5 basket-relative quintile tiers (`Bottom 0–19th` crimson → `Mid 40–59th` amber → `Top 80–100th` emerald). **P/E** is automatically inverted (`lower = greener`), and hovering any shaded cell reveals its exact percentile rank.
- **`Export CSV (N)` Button:** Downloads a clean spreadsheet-ready `.csv` file covering 28 fundamental, valuation, growth, margin, and guidance columns across all active peers.
- **Right Panel (5-Axis Fundamental Strength Radar):** Compares stocks across **OPM %**, **Sales Growth (YoY)**, **EPS Growth (YoY)**, **RoCE %**, and **ROE %** normalized to `0–100`:
  - **`vs Peer Avg` (Default):** Benchmarks your selected focal stock directly against the dashed **Peer Group Average** polygon, displaying exact `%` deltas and how many of the 5 metrics beat the peer average.
  - **`All Peers`:** Overlays every stock in the basket on one chart. Hover axes for exact `%` values and `0–100` scores; click any legend chip to switch the focal company.

### Tab 2: `Radar Matrix` (Multi-Axis Peer Radar Matrix)
- Compare all peers simultaneously across **Valuation** (P/E, EV/EBITDA), **Return on Capital** (RoCE %, ROE %), **Margin Trends** (TTM OPM %, YoY `4Q vs Prior 4Q` expansion), and **Guidance Reliability** (Hit Rate %, evaluated quarters, style).
- Switch between **`4 Pillars`** and **`7 Sub-Metrics`** granularity and **`Side-by-Side`** small-multiple cards vs. **`Overlay`** multi-peer chart.
- Customize **Composite Weights** via one-click presets (**Equal**, **Quality & Moat**, **Value Bias**, **Guidance Focus**) or click **Custom** to drag individual pillar weight sliders (unrated pillars never penalize composite scores, and active weights persist automatically in `localStorage` and your signed-in Google cloud account), sort any column in the breakdown table, export formula-safe **CSV** or landscape **PDF Scorecard**, and view both the Radar Matrix summary table and active composite weight mix inside exported **`Share HTML`** snapshots.

### Tab 3: `Valuation vs Growth`
- Choose from **5 quick presets** (`P/E vs Sales YoY`, `Fwd P/E vs Guided Sales`, `EV/EBITDA vs OPM %`, `P/B vs ROE %`, `P/E vs 3Y PAT CAGR`) or pick any of 15 X/Y metrics across Valuation, Growth, and Profitability.
- Bubbles scale by `sqrt(Market Cap)` across basket-median quadrant crosshairs. Check the omitted-ticker note when any peer lacks data, click any bubble to focus that company, or click **CSV** to download coordinates.

### Tab 4: `Bull / Base / Bear`
- Switch between **`Forward P/E`** and **`Forward EV/EBITDA`** exit modes (banks/NBFCs are automatically excluded in EV/EBITDA mode).
- Edit Bear, Base, or Bull growth `%` and exit multiples inline (saved locally and synced to your signed-in Google account with a live status indicator), compare CMP against the visual **Bear–Base–Bull range bar**, review the **Risk/Reward ratio**, reset individual rows or all overrides, and export **CSV** or a landscape **PDF**.

### Tab 5: `Relative Ratio`
- Select **Stock A** (numerator) and **Stock B** (denominator), click the **Swap A↔B** icon anytime, switch between **P/E**, **EV/EBITDA**, **P/B**, and **MCap/Sales**, and adjust lookback (**`1Y` | `3Y` | `5Y` | `All`**).
- Inspect the summary strip (**Current**, **Median**, **`-1σ / +1σ`**, **Z-Score**, **% vs Median**, and rich/cheap verdict), hover points for exact individual multiples and spread, and click **CSV** to export the aligned series.

### Tab 6: `Cash & WC`
- Review the sortable latest-FY table covering **CFO**, **Capex\***, **FCF**, **CFO/EBITDA %**, **CFO/PAT %**, **3Y Avg CFO/PAT**, **FCF/PAT %**, **Debtor**, **Inventory**, **Payable**, **CCC** (with YoY Δ badge), and **WC Days** (banks/NBFCs are excluded from WC benchmarks).
- Compare peers via the **Cash Conversion Benchmark** bar chart, click any row to inspect that stock's multi-year **CFO / Capex / FCF + CCC Trend** chart, and click **CSV** to export.

### Tab 7: `Thesis & Memo` & Global `Notes & Buy-Zone Hub`
- Record per-stock **Conviction** (`High` / `Medium` / `Low` / `Watchlist` / `None`), **Stance** (`Bullish` / `Neutral` / `Bearish`), **Buy Zone**, and **Exit Target** (with Bear/Base/Bull quick-fill target buttons and live `%` distance to CMP), plus structured **Core Thesis**, **Key Catalysts**, and **Key Risks** notes (saved locally and synced per stock to Firestore when signed in).
- Open the cross-basket **Notes & Buy-Zone Hub** from the Top Bar **Notes** link (or the sticky mobile bottom bar on Home) to see every noted stock across all baskets, KPIs (`Noted Stocks`, `In Buy Zone`, `High Conviction`, `Avg Exit Upside`), buy-zone filters, sorting, **Add Stock Note**, **Export CSV**, and one-click jump into any stock's Study view.
- Review the live scenario & guidance context strip, export a **Basket CSV**, or download a one-page per-stock **Research Memo PDF** (`equitypeerpace-memo-<ticker>.pdf`).

### Tab 8: `Correlation Matrix` (D3 Heatmap)
- Switch to **`Correlation Matrix`** to inspect an interactive **D3.js** heatmap of pairwise weekly return correlations (**Pearson `r`, `-1.00` to `+1.00`**) anchored on ISO-week Monday closes:
  - **Reading Colors:** Deep **Emerald (`+1.0`)** means two stocks tend to move up and down together in the same weeks; **Slate (`0.0`)** means uncorrelated movement; deep **Crimson (`-1.0`)** means inverse weekly movement (potential portfolio diversifiers).
  - **Order Switcher:** Toggle between **`Basket`** (current ticker order), **`Clustered`** (automatically groups strongly co-moving stocks into green blocks along the diagonal with smooth 300ms animations), and **`Avg r`** (ranks stocks from highest to lowest average correlation).
  - **Lookback Switcher (`1Y` | `3Y` | `5Y` | `All`):** Test whether sector co-movement has tightened or diverged over recent 1-year vs. multi-year cycles.
  - **Interactive Hover & Focus:** Hovering any cell highlights its full row & column crosshair and prints the exact correlation strength (`Strong positive`, `Moderate inverse`, etc.) and shared observation weeks; clicking any cell or ticker label focuses that company across the entire app.
  - **Basket Co-Movement Panel:** Automatically highlights the basket's **Most Correlated Pair**, **Best Diversifier (Least Correlated)**, and overall **Basket Average Correlation**.

---

## 6. Tracking Management Guidance, Cross-Peer Scorecard & Screener Growth

- **Cross-Peer Beat/Miss Scorecard (`Peer Cards` | `Cross-Peer Scorecard`):** Switch from individual peer cards to the side-by-side scorecard to compare Reliability Tier, Hit Rate %, B/In/M counts, Avg Drift %, management style, per-metric verdict cells (`Sales`, `OPM %`, `EBITDA`, `PAT`, `EPS`), and forward sales revision arrows. Filter by metric/verdict, sort columns, or click any 4Q pill to open the Revision Trail Drawer.
- **10 Fundamental Metrics & Direction-Aware Verdicts:** Track Higher-is-Better (`Sales`, `OPM / NIM %`, `EBITDA`, `Net Profit`, `EPS`, `Capex`) and Lower-is-Better (`Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`) metrics. Lower-is-better actuals below guidance score as a **Beat** with inverted **Guidance Drift** and revision styling.
- **Direct vs. Estimated & H1/H2 Mapping:** Tag entries `Direct` or `Estimated` with `Derivation Basis`, filter via `All · Direct · Estimated`, and enter `H1 FYxx` / `H2 FYxx` targets directly (automatically mapped to ending quarters `Sep` / `Mar`).
- **Sector-Specific External LLM Prompt Templates (`LLM Prompt`):** Choose **Auto-Detect** or any of **10 Indian equity sector archetypes** (including Pharma/Healthcare, FMCG/Staples, Auto/Mobility, and Infra/Energy/Capital Goods), toggle `2Y`/`3Y` horizon, simple-math derivation, and 4Q promise-vs-delivery context, or add optional custom focus notes (preferences save locally).
- **Dynamic Reliability Heatmap, Drift & Snapshot History:** Heatmap & Drift dynamically expand when expanded metrics are logged. If an Admin re-scans AI guidance (`Extract Guidance` / `Refetch Guidance`), open **Snapshot History** anytime to inspect or restore earlier AI versions while keeping manual entries untouched.
- **Exporting a Guidance & Revision History PDF (`PDF`):** Click **`PDF`** beside `JSON` and `Import` in the Guidance toolbar to download `EquityPeerPace_Guidance_<TICKER>_<YYYY-MM-DD>.pdf`. The report automatically fetches the latest archived AI snapshots and organizes credibility KPIs, current targets vs. actuals, complete Q1→Q4 revision trails, operational drivers, archived snapshots, commentary, and sources for the focused stock.
- **Screener Statements (`Abs` | `YoY %` | `QoQ %`, `Std` | `Compact` + CSV):** On the **Financials** section, switch any of the 6 statement tabs between absolute values, **YoY %**, and **QoQ %** growth (percentage rows show `pp` basis-point changes and zero bases display `NM`), toggle **Std | Compact** density for tighter multi-period scanning (saved locally), and click **CSV** to download the exact visible table.

---

## 7. Community Feedback, Feature Roadmap, Stock Queue & Admin Inbox

- **Submitting Feedback, Admin Messages & Stock Fetch Requests (`Feedback`):** Click **Feedback** in the Top Bar (or **Feedback & Roadmap** in the footer) to submit a **Bug Report**, **Feature Request**, **Guidance Issue**, **Stock Fetch Request**, or **Message Admin**, with optional contact email and session diagnostics. Guests see a prompt to **Sign in with Google** (or **Or unlock Admin**) before submitting.
- **Browsing & Upvoting the Feature Roadmap:** Switch to the **Feature Roadmap** tab inside the Feedback modal to browse planned and shipped features and read Admin notes (open to Guests). Sign in with Google to cast or toggle upvotes (`Top` / `Newest` sorting).
- **Requesting Missing Stocks (Non-Admin Users):** If a starter template or open study contains uncached NSE/BSE tickers, click **Request Fetch** (available on Starter Templates, the pending-tickers banner, and the **Stock Request Queue** tab) after signing in with Google so an Admin can fetch and cache the stock once for everyone. Once cached, guests and signed-in users alike can click **Load in Study** directly from the queue.
- **Admin Inbox & 1-Click Stock Fetch (`Admin` → `Inbox`):** Signed-in administrators see unread/pending badge counts on the **Admin** button and can filter submissions, promote feature requests onto the Public Roadmap, post replies, or click **Fetch Stock** to resolve pending ticker requests into the shared database.

---

## 8. Connecting AI Assistants via MCP (`Docs → MCP`)

- **Model Context Protocol (`equitypeerpace-mcp`):** Connect Claude Desktop, Cursor, VS Code Copilot, Windsurf, or custom AI agents directly to EquityPeerPace to query cached stocks, financial tables, peer matrices, weekly correlations, chart series, and management guidance—or (with authorization) trigger live scrapes, AI guidance extraction, and peer list updates.
- **Remote Streamable HTTP (`/mcp`):** Point your MCP client to `https://<your-app-host>/mcp` (or `http://localhost:3000/mcp`). Leave headers blank for **read-only** access to cached analytics, or pass `Authorization: Bearer <MCP_API_KEY>` (configured in server environment secrets) for full write and live-fetch capabilities.
- **Local Stdio (`npm run mcp`):** For local desktop clients such as Claude Desktop, run `npm run --silent mcp` inside your repository folder. Open **`Docs → MCP`** in the Top Bar for copy-paste client configs and the full 27-tool reference.

---

## 9. Troubleshooting

| Symptom | Cause | Resolution |
| :--- | :--- | :--- |
| Feedback or Request Fetch asks you to Sign In | Browsing is open in **Guest Mode**, while submissions & upvotes require an authenticated user | Click **Sign in with Google** inside the prompt (or Top Bar **Guest · Sign In**) to submit requests, upvotes, or Admin messages |
| Google Sign-In reports Firebase auth is not configured | `VITE_FIREBASE_API_KEY` is not set in `.env` or AI Studio Secrets | Paste your Firebase Web API key into `VITE_FIREBASE_API_KEY` in Secrets / `.env` and restart; Guest browsing & Admin password sessions continue to work either way |
| Upstream fetch buttons show a Lock icon | Upstream refetches require Admin authentication | Click **Admin / Setup Admin** in the Top Bar and sign in via verified Google Admin email/passcode—or sign in and click **Request Fetch** to queue the ticker |
| Existing browser-cached stocks aren't visible to other users | Stocks currently live only in your local Browser IndexedDB | Unlock Admin and click **Sync Local (N) → DB** in the toolbar to upload them with zero scraping |
| Signed-in user sees `Guest` or cannot sync cloud peer lists | Popup blocked or email not verified | Allow browser popups for Google Sign-In; ensure you sign in with a verified Google account |
| Correlation Matrix shows `—` for a pair | Fewer than 4 overlapping weekly price points in that lookback window | Switch Lookback from `1Y` to `3Y`/`All` or upload missing weekly closes via **Price CSV** |
| Heatmap button in Peer Matrix is disabled | Fewer than 2 peers are loaded | Add at least 2 peers to compute basket-relative percentile ranks |
| Screener.in returns HTTP 429 rate-limit | Upstream temporary throttling | Wait ~30 seconds and click **Retry**, or use **Import HTML** / **Import Industry HTML** |
| Want an offline shareable or printable guidance/chart report | Collaborator needs offline charts or a full company guidance audit | Click **Share HTML** for an interactive snapshot, **Export PDF** on charts for landscape chart panes, or **PDF** in Guidance for a full company revision & snapshot report |
