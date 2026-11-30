# EquityPeerPace — Requirements Specification (RS)

**Document ID:** EPP-RS-001  
**Version:** 2.2  
**Product:** EquityPeerPace — Indian Equity Peer Comparison & Management Guidance Workbench  
**Status:** Production Baseline

---

## 1. Purpose & Business Context

**EquityPeerPace** enables fundamental equity analysts, portfolio researchers, and active retail investors to compare **1 to 15 Indian listed equities (NSE/BSE)** side-by-side in a single, fast analytical terminal. Existing free tools scatter weekly price history, Screener.in financial statements, management guidance tracking, industry screening, and return correlations across disconnected browser tabs and force wasteful re-scraping on every visit.

EquityPeerPace unifies synchronized multi-pane charts, Screener.in 1st-level financial statements, management guidance accountability (Reliability Heatmap + Guidance Drift + Q1→Q4 Revision Trails + Snapshot Archives), a 5-axis focal-vs-peer fundamental radar, a D3 weekly price correlation matrix, and Screener.in market/industry discovery—backed by a **shared SQLite / Turso (libSQL) cache**, **Firebase Auth & Firestore** multi-user peer list galleries, and offline **Browser IndexedDB + portable JSON** persistence.

---

## 2. Target User Personas

| Persona | Primary Goal | Core EquityPeerPace Workflows |
| :--- | :--- | :--- |
| **Fundamental Equity Analyst** | Benchmark sector peers across growth, margins, capital efficiency, valuation multiples, and co-movement | Multi-pane Fair Comparison charts, Side-by-Side Peer Matrix (`Heatmap` + `Export CSV` + 5-axis `Focal vs Peer Avg` Radar), D3 `Correlation Matrix` (`Clustered` / `Avg r`), Guidance Drift |
| **Portfolio & Community Researcher** | Build sector peer lists from Screener.in industries, keep private watchlists, and share/clone public baskets | **Screener Market** industry explorer (~188 industries), **Google Sign-In**, `My Peer Lists` (Private/Public) & `Public Community Gallery` cloning, cross-device Chart Settings sync |
| **Workspace Administrator** | Control upstream rate limits, moderate feedback, and keep shared caches current | Role-gated **Admin** unlock, granular **Fundamentals / Prices / Guidance / All** refetches, AI snapshot archive & restore, **Sync Local → DB**, and **Admin Inbox** triage + 1-click requested stock fetch |
| **Earnings-Season Researcher** | Track whether management consistently beats, meets, or misses guidance and archive reports | 4-Quarter Reliability Heatmap, Actual vs. Midpoint Guidance Drift chart, AI Concall extraction, non-destructive **LLM Prompt & Import**, and **Guidance & Revision History PDF Export** |

---

## 3. Functional Requirements

### FR-01: Lazy-Load Study Launcher, Peer Basket Management & Home Navigation
- **FR-01.1:** Opening EquityPeerPace shall display the **Peer Study Launcher** (when no active study is loaded) with **zero automatic upstream scraping on initial page load**. Previously fetched stocks and saved lists shall hydrate immediately from the shared server DB (`/api/workspace/bootstrap`) and Browser IndexedDB, displaying a filterable **Shared Cached Stocks** table (CMP, Market Cap, Latest Quarter, Guidance badge, Last Fetched) for instant multi-select study launch.
- **FR-01.2:** Users shall be able to add, remove, focus, clear, or save between **1 and 15** NSE/BSE stock tickers via free-text input, **All Peer Lists** switcher, **Screener Market**, or curated **Starter Sector Templates** (`Value Retail`, `IT Services`, `Diagnostics`, `QSR Chains`) using `Open Instant` / `Open Cached` for cached stocks or routing uncached requests to `Request Fetch` (for non-admins) / `Fetch Missing` (for admins).
- **FR-01.3:** Live upstream stock fetches shall run sequentially with polite inter-stock pacing (~1.5s) and support mid-batch cancellation and per-ticker retry.
- **FR-01.4:** Historical 5-year weekly prices shall use an automatic fallback waterfall: **Yahoo Finance → Moneycontrol → Groww**, with an on-demand **Historical Price CSV Upload** fallback when live feeds are unavailable.
- **FR-01.5:** Fundamental financial statements shall be parsed from Screener.in (1st-level rows across Quarterly Results, Profit & Loss, Balance Sheet, Cash Flows, Ratios, and Shareholding Pattern), with an offline **Saved Screener HTML Import** fallback.
- **FR-01.6 (Global Home Navigation, Context-Aware Section Links & Sign-Out Return):** Users shall have an always-visible **Home** button in the Top Bar (plus **Home** buttons inside the Feedback, Screener Market, and Documentation modal headers) that closes open modals/drawers, clears transient validation notices, and returns directly to the landing page (`PeerStudyLauncher`). Top Bar study section links (**Charts**, **Peer Matrix**, **Guidance**, **Financials**) shall remain hidden until a peer study is active (`peerCount > 0`), and clicking any of them while on `Home` with an active study shall close the launcher and smooth-scroll directly to that section. Signing out of Google or locking an Admin session shall also return the user to the landing page automatically.

### FR-02: Shared Persistence (Turso / SQLite), Browser IndexedDB & Admin RBAC
- **FR-02.1:** The server shall maintain a shared persistent database via Drizzle ORM + `@libsql/client`, automatically creating local SQLite (`./data/equitypeerpace.db`) when `TURSO_DATABASE_URL` is unset or connecting to **Turso Cloud (libSQL)** when configured.
- **FR-02.2:** Each cached stock shall track independent domain timestamps (`fundamentalsFetchedAt`, `pricesFetchedAt`, `aiFetchedAt`) so **Refetch Fundamentals**, **Refetch Prices**, **Refetch Guidance**, or **Refetch All** can run granularly without discarding unchanged domains.
- **FR-02.3:** All upstream live scraping, batch stock/guidance refetching, local-to-DB migration (`Sync Local → DB`), and guidance snapshot restoration endpoints shall require **Admin authentication** via either a verified Firebase Google Admin ID token or a server-issued scrypt passcode session token (`12h` TTL, bootstrapped via `ADMIN_PASSCODE`, `ADMIN_EMAIL`, or first-run claim).
- **FR-02.4:** Browser IndexedDB (`equitypeerpace-local-db`, Schema Version 2) shall persist offline copies of fetched peers, `activeTickers`, saved peer lists, and cached Screener market industry pages (with seamless migration from `peerpace-local-db` and guidance keys `peerpace:guidance:v2` / `peerlens:guidance:v2` → `equitypeerpace:guidance:v2`).
- **FR-02.5:** Users shall be able to export and restore their complete workspace (stocks, active basket, guidance, and saved peer lists) via portable **`.json` (`Save JSON` / `Load JSON`, Schema Version 2)** backward-compatible with v1 snapshots.

### FR-03: Synchronized Multi-Pane Analytics (Sector-Adaptive 24-Metric Default Stack)
- **FR-03.1:** By default, EquityPeerPace shall load up to **24 synchronized full-width chart panes** ordered across 7 categories: **Stock Price** (`stock_price`); **Quarterly Results** (`Sales`, `Operating Profit`, `OPM %`, `PBT`, `EPS`, `Gross NPA %`, `Net NPA %`); **Balance Sheet** (`Borrowings`, `Other Liabilities`, `CWIP`, `Other Assets`); **Cash Flows** (`Cash from Operating Activity`, `Net Cash Flow`); **Ratios** (`Inventory Days`); **Shareholding Pattern** (`Promoters %`, `FII %`, `DII %`, `Public %`, `No. of Shareholders`); and **Quarterly Valuation** (`Quarterly P/E`, `Quarterly P/B`, `Quarterly EV/EBITDA`, `Quarterly Market Cap / Sales`). The default layout shall automatically filter sector-specific metrics without duplicating `Stock Price`.
- **FR-03.2:** Each chart pane shall feature a searchable, grouped **Metric Selector Dropdown** supporting full keyboard navigation (`ArrowUp`/`ArrowDown`, `PageUp`/`PageDown`, `Home`/`End`, `Enter`, `Escape`) and instant hover/focus **Metric Guide Popups** (**What**, **Peer check** with bank vs. non-bank nuance, **Direction**), plus a persistent `(i)` info button. Yearly valuation items shall be excluded in favor of quarterly/rolling valuation series, and all derived **TTM** and **Valuation** metrics shall display an inline **"How it's derived"** explanation banner.
- **FR-03.3:** Users shall be able to jump directly to any pane via a compact numbered **Pane Quick-Jump Strip**, add/remove panes (minimum 2), reorder panes via buttons or drag-and-drop, and restore sector defaults with one click (**Reset Defaults**).
- **FR-03.4:** Charts shall default their X-axis zoom selection to the **last 13 quarters through next 4 quarters** (while retaining full multi-year range access via drag, Reset, or `5Y`), and support `1Y`/`3Y`/`5Y` timeframes, **Fair Comparison (0% Indexed)**, **Multi Y-Axis (Fit Peers)**, **+45-day Reporting Lag**, Solo focus mode, interactive zoom/pan, and clickable Low/Mid/High guidance overlays.

### FR-04: Side-by-Side Peer Comparison Matrix (`Metrics & Radar` | `Correlation Matrix`)
- **FR-04.1:** The `#comparison` section shall provide an accessible tabbed layout switching cleanly between **Metrics & Radar** and **Correlation Matrix**, alongside top-right **Heatmap** (Metrics tab) and **Export CSV** actions.
- **FR-04.2 (Bulk CSV Export):** Users shall be able to download all active peers' financial, TTM, radar growth/margin, and guidance credibility metrics as an RFC 4180 UTF-8 BOM `.csv` file (`equitypeerpace-peer-matrix-<TICKERS>-<YYYY-MM-DD>.csv`) with spreadsheet formula-injection sanitization.
- **FR-04.3 (Basket Percentile Heatmap):** Toggling **Heatmap** (available with 2+ peers) shall shade numerical columns across 5 percentile tiers (`0–19th`, `20–39th`, `40–59th`, `60–79th`, `80–100th`) using mid-rank percentiles, automatically inverting **P/E** (`lower is cheaper`), combining ROCE/ROE percentiles, and leaving **CMP** unshaded.
- **FR-04.4 (5-Axis Focal vs. Peer Group Radar):** Placed side-by-side with the comparison table on desktop (`7/12` table + `5/12` radar), a **Fundamental Strength Radar** shall benchmark active peers across **5 axes**: `OPM %`, `Sales Growth (YoY)`, `EPS Growth (YoY)`, `RoCE %`, and `ROE %` on a peer-relative `0–100` scale. Users shall be able to switch between **`vs Peer Avg`** (focal stock polygon vs. arithmetic peer-group average polygon with beat count & `%` deltas) and **`All Peers`** overlay.
- **FR-04.5 (D3 Historical Price Correlation Matrix):** Under the **Correlation Matrix** tab, an interactive **D3.js** SVG matrix shall compute pairwise Pearson correlations (`r`, `-1.00` to `+1.00`) on **ISO-week Monday-aligned** weekly percentage returns (minimum 4 shared weeks), supporting **Order** switching (`Basket`, `Clustered` similarity grouping, `Avg r`), **Lookback** window filtering (`1Y`, `3Y`, `5Y`, `All`), rotated column labels for baskets `> 6` peers, hover crosshair row/column highlighting, luminance-aware WCAG cell text contrast, click-to-focus company synchronization, and **Basket Co-Movement** summary cards (`Most Correlated Pair`, `Best Diversifier`, `Basket Average Correlation`).

### FR-05: Management Guidance Workbench, Reliability Heatmap, Drift & Snapshot Archives
- **FR-05.1 (10 Fundamental Metrics & Direction-Aware Scoring):** Users shall track Low / Mid / High guidance ranges (past 4 quarters and up to 3 forward fiscal years) across **10 fundamental parameters**: six higher-is-better (`Sales / Revenue`, `OPM / NIM %`, `EBITDA`, `Net Profit (PAT)`, `EPS`, `Capex`) and four lower-is-better (`Borrowings / Debt`, `Gross NPA %`, `Net NPA %`, `Inventory Days`). Promise-vs-Delivery verdicts (`Beat`, `In-Range`, `Missed`), drift bias (`Conservative` vs. `Aggressive`), and revision colors shall invert automatically for lower-is-better metrics.
- **FR-05.2 (Direct vs. Estimated Basis & H1/H2 Ending-Quarter Mapping):** Every guidance entry and revision shall carry `guidanceBasis` (`direct` vs. `estimated`) and an explicit `derivationBasis` rationale whenever derived, filterable via `All · Direct · Estimated`. Half-yearly targets (`H1 FYxx` / `H2 FYxx`) shall normalize onto their ending quarter (`Sep` / `Mar`) as estimated quarterly entries plotted with +45-day reporting lag.
- **FR-05.3 (Structured Attribution & Official Source Types):** Every revision and driver shall support `speakerName`, `speakerDesignation`, and seven disclosure source types (`Concall`, `Presentation`, `Business Update`, `Quarterly Report`, `Annual Report`, `Exchange Filing`, `Other`).
- **FR-05.4 (Dynamic 4-Quarter Reliability Heatmap & Drift Trend):** Both views shall always display the 4 core P&L metrics (`Sales`, `OPM %`, `Net Profit`, `EPS`) and dynamically append any of the 6 expanded metrics once entries exist for that peer.
- **FR-05.5 (Non-Destructive Merge & Snapshot Archiving):** AI re-scans (`ai_web` origin) and external **LLM Prompt & Import** shall merge non-destructively with manual and document entries (`manual` / `document`), while server-side AI guidance refetches automatically archive prior AI snapshots into `guidance_snapshots` so administrators can inspect or restore earlier versions.
- **FR-05.6 (Expanded Chart Overlays):** Guidance overlays shall plot across all 10 matching fundamental panes while `Stock Price` remains unguided.
- **FR-05.7 (Structured Guidance & Revision History PDF Report):** Users shall be able to export all current guidance targets, actual-vs-promise evaluations, full chronological Q1→Q4 revision trails, operational unit drivers, archived historical AI snapshots (freshly hydrated from `/api/stocks/:ticker/guidance/snapshots`), commentary, and citations for the selected focal company as an **A4 Portrait Vector PDF** (`EquityPeerPace_Guidance_<TICKER>_<YYYY-MM-DD>.pdf`) complementing the JSON backup export.

### FR-06: In-App Documentation Viewer
- **FR-06.1:** Five authoritative Markdown specifications (`RS`, `FS`, `DS`, `UM`, `TP`) shall live in `/docs` and be readable inside EquityPeerPace via a **Docs** modal accessible from the Top Bar.
- **FR-06.2:** The modal shall support tab switching, in-document search, clickable section outline sidebar, and Copy / Download Markdown actions.

### FR-07: Self-Contained Read-Only Interactive HTML Snapshot (`Share HTML`)
- **FR-07.1:** Users shall be able to export the exact current workspace state into a single, offline-ready, zero-dependency `.html` file (`equitypeerpace-snapshot-<TICKERS>-<YYYY-MM-DD>.html`).
- **FR-07.2:** Recipients opening the `.html` file offline shall retain display-only interactivity (synchronized crosshairs/tooltips, zoom/timeframe, Fair Comparison, Multi Y-Axis, Peer Matrix, Radar, Guidance Heatmap/Drift, read-only Trail drawer, Financial Statement tabs) with zero external CDN/network calls and zero mutation/export controls.

### FR-08: High-Resolution Vector PDF Chart Export (`Export PDF`) & Theme Support
- **FR-08.1:** Users shall be able to export the active multi-pane chart view into a high-resolution vector multi-page **A4 Landscape PDF** (`EquityPeerPace_Charts_<TICKERS>_<YYYY-MM-DD>.pdf`, 2 panes per page) directly in the browser without `window.open` popups.
- **FR-08.2:** Exported PDFs shall capture all active filters, Page 1 executive summary & peer legend, derivation notes, latest peer value ribbons, and visible Low/Mid/High guidance overlays.
- **FR-08.3:** EquityPeerPace shall provide a persistent **Light / Dark** theme toggle in the Top Bar covering all charts, D3/Recharts visualizations, tables, and modals.

### FR-09: Guest Mode, Multi-User Authentication & Cloud Peer List Galleries (Firebase Auth + Firestore)
- **FR-09.1 (Guest Browsing vs. Authenticated Mutations):** Unauthenticated guests (`Guest · Sign In`) may freely browse all already-fetched shared stocks, synchronized charts, peer comparison matrices, guidance reports, public peer lists, and public feedback/stock-request boards. Signing in via **Google Sign-In** (Firebase Authentication) is required to request new stock fetches, message Admin, submit feedback/bug/feature/guidance reports, upvote roadmap items, or sync personal peer lists and chart preferences.
- **FR-09.2:** Signed-in users shall have a private PII-isolated profile (`/users/{uid}`), cross-device per-user **Chart Settings** sync (`/userSettings/{uid}`), private and public peer list authoring (`/peerLists/{listId}` with `visibility: 'public' | 'private'`), 1-click **Sync Local → Cloud**, and 1-click **Clone** from the **Public Community Gallery** (atomically incrementing `cloneCount`).
- **FR-09.3:** Firestore Security Rules shall strictly enforce owner isolation on `/users` and `/userSettings`, visibility/ownership boundaries on `/peerLists`, immutable audit fields, bounded array sizes (`1..15` tickers, `1..48` chart panes), and admin escalation prevention on `/admins`.
- **FR-09.4 (Secret-Free Firebase Client Configuration):** Client Firebase initialization (`src/lib/firebaseConfig.ts`) shall resolve `VITE_FIREBASE_API_KEY` from environment variables paired with non-secret project defaults (or optional gitignored local JSON), keeping zero literal API keys in tracked source files and degrading cleanly to read-only Guest Mode whenever no API key is configured.

### FR-10: Screener.in Market & Industry Explorer (`Screener Market`)
- **FR-10.1:** Users shall be able to browse **~188 Screener.in `/market/` industries** via a dedicated modal, filter industries by name, and sort by Name, Total Market Cap, Company Count, ROCE %, Sales Growth %, Median P/E, or 1Y Return.
- **FR-10.2:** Drilling into an industry shall display its constituent company table with live column sorting (`CMP`, `P/E`, `Market Cap`, `Div Yld`, `NP Qtr`, `Qtr Profit Var`, `Sales Qtr`, `Qtr Sales Var`, `ROCE %`), multi-column Min/Max range filters with removable filter chips, market-cap quick thresholds (`500`, `1000`, `5000` Cr), offline **Saved Industry HTML Import**, and 1-click **Save & Study** basket creation.

### FR-11: Community Feedback, Feature Upvoting Roadmap, Stock Queue & Admin Inbox
- **FR-11.1 (Login-Gated Feedback Submission):** Signed-in Google users (or unlocked Admins) shall be able to submit structured **Bug Reports**, **Feature Requests**, **Stock Fetch Requests**, **Guidance Corrections**, and **Messages to Admin** via `CommunityFeedbackModal`, optionally attaching sanitized workspace diagnostics without exposing PII publicly. Unauthenticated guests are shown an explicit sign-in prompt (`401 requiresLogin: true` on `POST /api/feedback`).
- **FR-11.2 (Public Feature Roadmap & Login-Gated Upvoting):** Anyone (including guests) may read and filter the **Feature Roadmap** (`Under Review`, `Planned`, `In Progress`, `Shipped`) sorted by `Top` or `Newest`, while toggling upvotes (`POST /api/roadmap/:id/upvote`) requires a verified signed-in Google user or Admin session (`feature_upvotes`, identity derived strictly server-side).
- **FR-11.3 (Missing Stock Request Queue):** Guests and signed-in users may view pending and fulfilled tickers on the **Stock Request Queue** and open cached stocks immediately (`Load in Study`); submitting a new stock fetch request requires sign-in, deduplicates server-side via `requestCount`, and updates to **Fetched & Cached** once stocked in SQLite/Turso.
- **FR-11.4 (Admin Inbox Triage & 1-Click Stock Fulfillment):** Verified administrators shall view unread/pending badges, filter inbox submissions by category/status, reply with `adminReplyNote`, promote/update roadmap status, delete spam, and execute 1-click **Fetch & Cache Stock** directly from the Admin Inbox.

---

## 4. Non-Functional Requirements

| Category | Requirement | Target / Verification |
| :--- | :--- | :--- |
| **Database Flexibility** | Zero-setup local SQLite or cloud Turso libSQL | Runs immediately out-of-the-box with `./data/equitypeerpace.db`; scales cleanly when `TURSO_DATABASE_URL` is configured |
| **Zero Idle Scraping** | Polite lazy-load architecture | Zero external Screener/Yahoo/Gemini calls on initial load; sequential 1.5s batch pacing + independent domain refetch scopes |
| **Security & RBAC** | Server-side secrets, strict Firestore RBAC, token-derived identity & XSS hardening | Backend/DB/passcode secrets stay strictly in server `process.env`; `VITE_FIREBASE_API_KEY` loads via env without tracked secrets; feedback/upvote mutations verify Firebase/Admin tokens; verified against 12 adversarial Firestore scenarios; zero `dangerouslySetInnerHTML` |
| **Offline Portability** | Zero-dependency shareable snapshots & print-ready PDFs | Exported `.html` opens via `file://` with 0 network requests; `.pdf` uses pure `jsPDF` vector primitives |
| **Responsiveness & Accessibility** | Desktop/mobile integrity & WCAG contrast | Zero horizontal viewport overflow at `1440×900` and `390×844`; full keyboard navigation in metric selectors; luminance-tested D3 cell labels |
| **Maintainability** | Pure logic decoupled & unit-tested | Deterministic `node:test` suites covering valuation, metric guides, chart & guidance PDF exports, HTML snapshot, CSV export, percentile heatmap, 5-axis radar, D3 correlation math/clustering, market filters, guidance, Firebase config resolution, feedback/PII sanitization, DB repository, User/Admin Auth, and Firestore rules |

---

## 5. Out-of-Scope & Constraints

- **No Automated Brokerage Execution:** EquityPeerPace is an equity research and financial analysis terminal and does not place trades or issue investment advice.
- **No Unattended Remote Git Push:** Source code is packaged GitHub-ready; pushing to a remote repository is performed by the workspace owner.
