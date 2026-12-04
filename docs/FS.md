# EquityPeerPace — Functional Specification (FS)

**Document ID:** EPP-FS-001  
**Version:** 2.3  
**Product:** EquityPeerPace  
**Audience:** Product Owners, Engineers, QA Reviewers

---

## 1. Navigation & Workspace Shell

EquityPeerPace operates as a single-page analytical workbench structured around a sticky three-zone Top Bar, a workspace control bar (`PeerBasketBar`), an optional landing/launcher view (`PeerStudyLauncher`), and four vertically sequenced analytical sections:

| Top Bar Zone | Elements | Behavior |
| :--- | :--- | :--- |
| **Left (Brand)** | `EquityPeerPace` wordmark | Returns directly to Landing Page (`Home`), closes open modals/drawers, and scrolls to `#top` |
| **Center (Navigation)** | `Home` · `Charts` · `Peer Matrix` · `Guidance` · `Financials` · `Docs` | `Home` (always visible on mobile & desktop) returns to `PeerStudyLauncher`; `Charts`, `Peer Matrix`, `Guidance`, and `Financials` remain hidden until a peer study is loaded (`peerCount > 0`), and clicking any of them from `Home` exits the launcher and smooth-scrolls to that section; `Docs` opens the in-app Documentation Viewer Modal |
| **Right (Auth, Feedback, Admin, Theme & CTA)** | `Guest · Sign In` / User Avatar Chip (`Sign Out`) · `Feedback` · `Admin` *(with Inbox badge)* / `Setup Admin` · `Light / Dark` · `Extract Guidance` | Google Sign-In & Sign-Out (sign-out returns automatically to `Home`); Community Feedback / Roadmap / Stock Queue modal; Admin DB/refetch & Inbox modal; Light/Dark toggle; server-side AI guidance extraction across loaded peers |

---

## 2. Study Launcher, Cloud Sync & Local Persistence Lifecycle

### 2.1 Shared DB & IndexedDB Hydration (Zero Idle Scraping)
1. On application mount, EquityPeerPace queries `GET /api/workspace/bootstrap` to hydrate cached stocks, guidance, saved peer lists, default chart settings, and Admin status from the shared **SQLite / Turso** database, and concurrently reads Browser IndexedDB (`equitypeerpace-local-db`, Version 2).
2. No external stock, market, or Gemini API requests fire automatically on page load.
3. If an Admin has locally cached stocks or peer lists in Browser IndexedDB not yet in the shared database, **Sync Local (N) → DB** copies them to `/api/db/import-local` without re-scraping upstream sources.
4. Legacy storage (`peerpace-local-db`, `peerpace:guidance:v2`, `peerlens:guidance:v2`) migrates automatically on first load.

### 2.2 Peer Study Launcher (`PeerStudyLauncher`) & `PeerBasketBar`
- Displayed initially on the landing page when no active basket is loaded, or opened anytime via the header **Home** button / **All Peer Lists / Back to Study**:
  - **Guest Mode Read-Only Banner:** Unauthenticated visitors can browse all cached stocks, launch studies, view charts, and read community lists freely; signing in unlocks cloud sync, submitting fetch requests, messaging the admin, and roadmap upvoting.
  - **Shared Cached Stocks Table:** Filterable workspace table of all stocks already cached in the shared DB showing **Ticker & Company**, **CMP**, **MCap**, **Latest Quarter**, **Guidance** snapshot availability, and **Last Fetched** timestamp, with multi-select checkboxes (**1 or more** tickers, no upper limit) to **Open Instant** in a new comparison study.
  - **Scalable Peer Group Directory (`PeerGroupDirectory` — My Peer Lists & Public Community Gallery):** Built to stay fast and navigable across **250–300+ peer groups** (from single-stock lists to 55+ stock NSE Level-4/Level-5 baskets) with up to **140-character** list names and **100-character** sector tags:
    - **Adaptive View Modes (`Table` | `Cards`):** Automatically defaults to a compact paginated **Table** view (`25` rows/page) whenever `> 12` peer groups exist; users can switch anytime to **Cards** view (displaying wrapped 10-ticker previews + `+N more` pills without horizontal clipping).
    - **Left Sector Facet Sidebar:** Collapsible desktop/mobile sector rail listing all distinct sectors with live group counts and instant sector filtering.
    - **Multi-Field Instant Search (`/` shortcut), A–Z Jump Bar & Cache Readiness Chips:** Filter simultaneously by list name, sector tag, notes, ticker symbol, or company name; jump alphabetically via `A–Z` / `#`; or narrow by `All`, `Ready Instant`, `Partial`, `Uncached`, `Pinned`, and `Public`/`Private` status.
    - **My Peer Lists vs. Public Gallery Actions:** Supports `Public`/`Private` visibility toggles, pin/unpin, inline edit, duplicate, delete, **Sync Local Lists to Cloud**, and 1-click **Clone to My Lists** (`cloneCount` increment) or **Open Instant / Open Cached / Fetch & Study**.
  - **Quick Switcher (`Peer Lists (N)`) & Scrollable Active Basket (`PeerBasketBar`):** Clicking **`Peer Lists (N)`** opens a searchable dropdown displaying up to 40 matched peer lists with a `Ready instant only` toggle, live cache-coverage badges, and full `↑`/`↓`/`Enter` keyboard selection. When an active study holds `> 12` stocks, the active ticker chip tray automatically constrains to a scrollable container (`max-h-32 overflow-y-auto`) with no maximum ticker cap.
  - **Starter Sector Templates:** Curated presets (`Value Retail`, `IT Services`, `Diagnostics`, `QSR Chains`) showing cache coverage and contextual actions: **Open Instant** when all tickers are cached, **Open Cached (N)** + **Request** when partially cached, or **Request Fetch** / **Fetch & Study** (Admin) alongside **Save List**.
  - **Pending Unfetched Tickers Banner (`PeerBasketBar`):** When a basket contains uncached tickers and the user is not an authenticated Admin, displays **Request Fetch (N)** (routes to Feedback/Requests or prompts Google Sign-In if in Guest Mode) as the primary action with a secondary **Admin Fetch** option.
  - **New Custom List / Load JSON / Import HTML / Explore Screener Market:** Direct creation (accepting **1 or more** tickers with no maximum limit) and offline import actions.

### 2.3 Granular Admin-Gated Refetches (`RefetchScope`) & Session Return
- **Admin Authentication (`AdminAccessModal`):** Supports two verification paths:
  1. **Google Sign-In (Workspace Owner / `/admins/{uid}`):** Verified server-side via Firebase Admin ID token (`Authorization: Bearer <idToken>`). Clicking **Sign Out of Google** clears Admin session state and automatically returns the user to the Landing Page (**Home**).
  2. **Admin Passcode:** Verified against `ADMIN_PASSCODE` env var or first-run claimed scrypt hash stored in `app_config` (12-hour signed Bearer session token held in memory). Clicking **Lock Admin Session** locks elevated controls and automatically returns the user to **Home**.
- **Independent Refetch Scopes (`POST /api/stock/refetch`):**
  - `Refetch Fundamentals`: Refreshes Screener.in financials & ratios while preserving cached weekly prices.
  - `Refetch Prices`: Refreshes weekly prices (**Yahoo Finance → Moneycontrol → Groww**) while preserving Screener fundamentals.
  - `Refetch Guidance`: Archives prior AI guidance into `guidance_snapshots` before running Gemini search grounding, replacing only `ai_web` entries while preserving `manual` and `document` entries.
  - `Refetch All`: Refreshes both fundamentals and weekly prices sequentially (~1.5s pacing).
  - Compact chip readouts on the focused ticker show exact per-domain dates: `Fund <date> · Prices <date> · Guid <date>`.
- **Admin Inbox Tab (`AdminAccessModal`):** Authenticated administrators receive unread/pending indicator counts in the Top Bar and can switch to the **Inbox** tab to filter submissions (`All`, `Bug Report`, `Feature Request`, `Stock Fetch Request`, `Guidance Issue`, `Message Admin`), update workflow statuses (`New`, `Reviewed`, `In Progress`, `Resolved`, `Archived`), toggle public roadmap visibility & stage, post an **Admin Note**, delete entries, or click **Fetch Stock** to scrape and cache a requested ticker once for all users.

### 2.4 Screener.in Market & Industry Explorer (`ScreenerMarketExplorerModal`)
- **Industry Directory (`GET /api/screener/market`):** Displays ~188 Screener.in industries cached in both shared SQLite/Turso and local IndexedDB, with live search, sorting (`Name`, `Total MCap`, `Companies`, `ROCE %`, `Sales Gr %`, `Median P/E`, `1Y Return`), and offline **Import Directory HTML** fallback.
- **Industry Drill-Down (`GET /api/screener/market/industry`):** Displays paginated company rows (`CMP`, `P/E`, `Mar Cap`, `Div Yld`, `NP Qtr`, `Qtr Profit Var`, `Sales Qtr`, `Qtr Sales Var`, `ROCE %`) with:
  - Click-to-sort column headers (`desc → asc → none`).
  - Expandable multi-column **Min/Max Range Filters** with removable active filter chips and quick Market Cap threshold buttons (`All`, `>= 500 Cr`, `>= 1,000 Cr`, `>= 5,000 Cr`).
  - Scrollable selection tray (`max-h-24 overflow-y-auto`, **1 or more** tickers with no maximum cap) allowing 1-click **Save & Study** or **Add to Basket**.

### 2.5 Portable Workspace `.json`, Offline `.html` & Vector `.pdf` Exports
- **Save JSON / Load JSON:** Exports/imports v2 workspace snapshots (`{ app: "EquityPeerPace", schemaVersion: 2, activeTickers, peers, guidanceByTicker, savedPeerLists }`, maintaining v1 compatibility) with strict validation.
- **Share HTML:** Generates a single zero-dependency, offline-ready `.html` file (`equitypeerpace-snapshot-<TICKERS>-<YYYY-MM-DD>.html`) retaining synchronized hover crosshairs, zoom sliders, Fair Comparison, Multi Y-Axis, Peer Matrix & Radar summary, Guidance Heatmap/Drift toggles, read-only Trail drawer, and Financial Statement tabs with zero API calls or mutation controls.

---

## 3. Multi-Pane Synchronized Charts (`#charts`)

- **Sector-Adaptive 24-Metric Default Stack:** Opens with up to **24 full-width synchronized panes** ordered across 7 categories (**Stock Price**, **Quarterly Results**, **Balance Sheet**, **Cash Flows**, **Ratios**, **Shareholding Pattern**, **Quarterly Valuation**), automatically hiding bank-only NPA panes for non-bank baskets and non-bank-only panes (`CWIP`, `Inventory Days`, `EV/EBITDA`) for pure banks, paired with a numbered **Pane Quick-Jump Strip** and **Reset Defaults**.
- **Searchable Metric Selector, Hover Guides & Keyboard Navigation:** Grouped `<optgroup>`-style `MetricSelectorDropdown` with live search, full keyboard navigation (`ArrowDown`/`ArrowUp`, `PageDown`/`PageUp`, `Home`/`End`, `Enter`, `Escape`), hover/focus **Metric Guide Popups** (**What**, **Peer check**, **Direction**), and a persistent `(i)` info trigger.
- **Derived Formula Transparency & Default Zoom:** Inline **"How it's derived"** banners appear strictly on derived TTM and Valuation panes (yearly valuation duplicates removed). Initial X-axis zoom defaults to the **last 13 quarters through next 4 quarters**, alongside `1Y`/`3Y`/`5Y` timeframes, **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, **+45-day Reporting Lag**, Solo focus, and clickable guidance overlays.
- **Cross-Device User Chart Settings Sync:** Signed-in Google users automatically sync `timeframe`, `fairComparison`, `multiYAxis`, `reportingLagEnabled`, `showGuidanceOverlay`, and ordered `paneMetrics` to `/userSettings/{uid}` in Firestore.
- **Vector PDF Export (`Export PDF`):** Exports multi-page **A4 Landscape PDF** (`EquityPeerPace_Charts_<TICKERS>_<YYYY-MM-DD>.pdf`, 2 panes/page) via pure `jsPDF` vector primitives preserving Page 1 executive summary, all active filters, derivation notes, latest peer values, and guidance overlays.

---

## 4. Side-by-Side Peer Matrix (`#comparison`)

### 4.1 Tabbed Section Header & Global Actions
- **View Tabs (`role="tablist"`):**
  - **`Metrics & Radar`:** Responsive split layout (`7/12` Metrics Table + `5/12` Fundamental Strength Radar on desktop; stacked vertically below `1024px`).
  - **`Correlation Matrix`:** Full-width D3 historical weekly price correlation heatmap + Basket Co-Movement panel.
- **Header Toolbar Actions:**
  - **`Heatmap` Toggle** *(Metrics & Radar tab)*: Color-codes numerical matrix cells by basket-relative percentile rank across 5 accessible tiers (`Bottom 0–19th`, `Low 20–39th`, `Mid 40–59th`, `High 60–79th`, `Top 80–100th`) with an explanatory legend footer. **P/E** is inverted (`lower is cheaper` = greener), **ROCE / ROE** blends both percentiles, **CMP (₹)** remains unshaded, and ties receive identical mid-rank percentiles. Disabled when `< 2` peers are active.
  - **`Export CSV (N)` Button**: Downloads `equitypeerpace-peer-matrix-<TICKERS>-<YYYY-MM-DD>.csv` containing 28 columns (ticker, company, source type, market cap, CMP, 52W High/Low, P/E, BV, dividend yield, TTM P&L/OPM/EPS, ROCE/ROE, Radar YoY growth/NPM, guided sales low/mid/high, direction, hit rate, management style, fetch date) encoded in UTF-8 BOM + RFC 4180 CSV with formula-injection escaping (`=`, `+`, `-`, `@`, tab, CR prefixed with `'`).

### 4.2 5-Axis Focal vs. Peer Group Radar (`PeerRadarChart`)
- **Five Fundamental Axes (`src/utils/focalPeerRadar.ts`):**
  1. **OPM %:** Latest TTM Operating Profit Margin %.
  2. **Sales Growth (YoY %):** Trailing 4Q Sales vs. prior 4Q Sales (annual FY / TTM fallbacks).
  3. **EPS Growth (YoY %):** Trailing 4Q EPS vs. prior 4Q EPS (annual FY / TTM fallbacks).
  4. **RoCE %:** Latest Return on Capital Employed %.
  5. **ROE %:** Latest Return on Equity %.
- **Modes (`vs Peer Avg` | `All Peers`):**
  - **`vs Peer Avg` (Default):** Plots the focal company polygon against a dashed amber polygon representing the arithmetic mean of the other peers in the basket, plus a footer badge tallying how many metrics beat Peer Avg (`X/5 metrics ahead`) and axis-by-axis deltas (`+4.2%` / `-1.8%`).
  - **`All Peers`:** Overlays every active peer polygon simultaneously on the `0–100` peer-relative min-max scale (neutral `50` when tied or single-stock).
- **Focus Synchronization:** Clicking any table row or Radar ticker chip updates `focalTicker` across charts, radar, and financial tables.

### 4.3 D3 Historical Price Correlation Matrix (`PriceCorrelationMatrix`)
- **Methodology:** Anchors weekly close prices onto **ISO-week Monday keys (`YYYY-MM-DD`)** so Yahoo, Moneycontrol, Groww, and CSV feeds align cleanly, computes week-over-week percentage returns, and calculates exact pairwise **Pearson correlation (`r`, `-1.00` to `+1.00`)** requiring at least `4` overlapping return weeks.
- **Interactive D3 Controls:**
  - **Order Switcher (`Basket` | `Clustered` | `Avg r`):** Smoothly animates SVG cells and row/column labels over `300ms` (`d3.easeCubicOut`) using D3 band scales:
    - `Basket`: Active basket order.
    - `Clustered`: Greedy nearest-neighbor similarity ordering starting from the strongest correlated pair so co-moving sector clusters appear as contiguous green blocks along the diagonal.
    - `Avg r`: Ranked descending by mean pairwise correlation against all other peers.
  - **Lookback Switcher (`1Y` | `3Y` | `5Y` | `All`):** Filters weekly returns prior to computing pairwise correlations and updates the active date range label.
- **Visual Ergonomics & Crosshair Focus:**
  - Continuous 5-stop diverging D3 color scale (`-1.0` crimson inverse → `0.0` slate uncorrelated → `+1.0` emerald move-together) with automatic luminance-based text contrast (`#0F172A` vs `#FFFFFF`/`#F8FAFC`).
  - Top column ticker labels automatically rotate `-38°` with expanded top/right SVG margins whenever `> 6` peers are active (supporting large multi-peer baskets cleanly without clipping).
  - Hovering any cell illuminates its crosshair row & column (`opacity: 1` while dimming off-crosshair cells to `0.45`), highlights axis labels, and updates the live **Hover Readout** (`TICKER_A × TICKER_B · Strength · Xw · r`). Clicking any cell or label focuses that company across the workbench.
- **Basket Co-Movement Panel:** Displays **Most Correlated Pair**, **Best Diversifier (Least Correlated)**, **Basket Average Correlation** (`validPairs / totalPairs`), and the continuous diverging legend bar.

---

## 5. Management Guidance Workbench (`#guidance`)

### 5.1 Peer Guidance Summary Cards & Dynamic Reliability Heatmap
- **Summary Cards:** Selectable peer cards showing 4-quarter color-coded badge strips (`In-Range`, `Beat`, `Missed`, `Mixed`, `Untracked`), overall reliability tier (`High`, `Moderate`, `Low`, `Unrated`), and AI guidance fetch date.
- **Dynamic 4-Quarter Reliability Heatmap:** Always displays the 4 core P&L metrics (`Sales / Revenue`, `OPM / NIM %`, `Net Profit (PAT)`, `EPS`) across the last 4 reported quarters, and **dynamically appends** any active expanded metrics (`EBITDA`, `Capex`, `Borrowings`, `Gross NPA %`, `Net NPA %`, `Inventory Days`) when entries exist. Estimated cells display an `Est.` cue. Clicking evaluated cells opens the Revision Trail Drawer; clicking untracked cells pre-fills **Add Range**.

### 5.2 4-Quarter Guidance Drift Trend Chart
- Plots actual vs. midpoint delta (`((Actual - Guided Midpoint) / |Guided Midpoint|) × 100`) around a dashed `0%` baseline with automatic direction-aware inversion for lower-is-better metrics (`Borrowings`, `Gross/Net NPA %`, `Inventory Days`), dynamic metric toggles, and bias badges (`Conservative`, `Aligned`, `Aggressive`, `Unrated`).

### 5.3 Direct vs. Estimated Basis, H1/H2 Normalization, Trails & Snapshot Archives
- **Grouped 10-Metric Selector & Units:** Supports `YoY Growth %`, `Margin / Ratio %`, `Absolute ₹ Cr`, `EPS ₹`, and `Days`, plus qualitative phrase auto-parsing (`"mid-teens"` → `14–16%`).
- **Direct vs. Estimated Basis & H1/H2 Mapping:** Tag entries/revisions `Direct` or `Estimated` with `Derivation Basis`, filterable via `All · Direct · Estimated`. `H1 FYxx` / `H2 FYxx` targets normalize automatically onto their ending quarter (`Sep` / `Mar`) as estimated quarterly entries aligned with +45-day reporting lag.
- **Origin-Aware Non-Destructive Merge & Snapshot Restore:** Entries record origin (`ai_web`, `manual`, `document`), structured `Speaker Name`, `Designation`, and 7 disclosure source types. AI guidance refetches archive prior snapshots into **Snapshot History**, enabling administrators to preview and restore earlier AI versions anytime without overwriting `manual` or `document` entries.
- **Structured Guidance & Revision History PDF Export (`PDF`):** Alongside `JSON` export and `Import`, clicking **`PDF`** in the `#guidance` toolbar fetches fresh archived AI snapshots from `/api/stocks/:ticker/guidance/snapshots` and downloads a structured multi-page **A4 Portrait Vector PDF** (`EquityPeerPace_Guidance_<TICKER>_<YYYY-MM-DD>.pdf`) containing Executive Credibility KPIs, Current Guidance Targets & Actual-vs-Promise Ledger, complete Q1→Q4 revision trails, operational unit drivers, archived historical AI snapshots, management commentary, and source citations for the focused company.

---

## 6. Screener Financial Statements (`#financials`)

- Displays clean 1st-level tables for the focused stock across six tabs: **Quarters**, **Profit & Loss**, **Balance Sheet**, **Cash Flow**, **Ratios**, and **Shareholding**.
- Automatically appends up to **3 forward projected FY columns** to the Profit & Loss table whenever explicit management or analyst guidance exists.

---

## 7. In-App Documentation Modal

- Triggered via **Docs** in the Top Bar.
- Renders all six `/docs/*.md` specifications (`RS`, `FS`, `DS`, `UM`, `TP`, `MCP`) via a safe pure-React Markdown AST renderer (zero raw HTML injection).
- Provides document tabs, live keyword search with hit count, clickable section outline sidebar (desktop), **Copy MD**, **Download `.md`**, **Home** button (returns directly to landing page), and `Escape`/backdrop close.

---

## 8. Community Feedback, Feature Roadmap & Stock Queue (`CommunityFeedbackModal`)

- Accessible from **Feedback** in the Top Bar or **Feedback & Roadmap** in the footer across three tabs (includes a **Home** button in its modal header, as does `ScreenerMarketExplorerModal`):
  1. **Send Feedback / Bug *(Login Required)*:** Structured form supporting **Bug Report**, **Feature Request**, **Stock Fetch Request**, **Guidance Issue**, and **Message Admin**, with optional contact email and toggleable workspace diagnostics (`activeTickers`, `focalTicker`, `theme`, `peerCount`). Unauthenticated guests see an inline sign-in prompt (**Sign in with Google** / **Or unlock Admin**) with the submit button disabled (`Sign in to Submit`). Feature requests auto-seed onto the Public Roadmap with an initial creator upvote.
  2. **Feature Roadmap *(Guest Readable · Login Required to Upvote)*:** Displays non-PII feature items filtered by status (`All`, `Under Review`, `Planned`, `In Progress`, `Shipped`) and sorted by `Top Voted` or `Newest` with inline **Admin Note** replies. Clicking the upvote counter while unauthenticated triggers an inline **Sign in with Google** prompt; signed-in votes toggle atomically on the server.
  3. **Stock Request Queue *(Guest Readable · Login Required to Request)*:** Displays requested NSE/BSE tickers with aggregated request counts (`×N requests`) and current fulfillment status (`Pending Admin Fetch`, `Fetched & Cached`, `Declined`). Guests can browse the queue and click **Load in Study** on any already-cached stock, while submitting a new ticker via the quick request bar requires sign-in.

---

## 9. Model Context Protocol (MCP) Integration (`equitypeerpace-mcp`)

- **Dual Transports:** Exposes the full EquityPeerPace analytical and database surface over stateless **Streamable HTTP** (`POST/GET/DELETE /mcp`, with public catalog discovery at `GET /api/mcp/info`) and local **stdio** (`npm run mcp`).
- **Tools, Resources & Prompts:** Provides **27 MCP tools** (16 read-only cached analytics/query tools + 11 privileged write/fetch/import/triage tools), **5 MCP resources & URI templates** (`workspace/summary`, `metrics/catalog`, `peer-lists`, `stocks/{ticker}`, `docs/{doc}`), and **3 research prompts** (`peer-comparison-brief`, `guidance-credibility-audit`, `sector-screening-workflow`).
- **Access Control:** HTTP callers without credentials receive read-only access to cached data and public views; write, scrape, and AI extraction tools require `Authorization: Bearer <MCP_API_KEY>` or Admin credentials (`MCP_READ_ONLY=true` optionally enforces read-only mode). See [`docs/MCP.md`](./MCP.md) for full client setup and tool catalog.

