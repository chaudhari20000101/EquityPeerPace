export const SNAPSHOT_BODY_HTML = `
  <header class="topbar" data-testid="snapshot-topbar">
    <div class="container topbar-inner">
      <a href="#charts" class="brand">EquityPeerPace</a>
      <nav class="nav-links" aria-label="Snapshot sections">
        <a href="#charts">Charts</a>
        <a href="#comparison">Peer Matrix</a>
        <a href="#guidance">Guidance</a>
        <a href="#financials">Financials</a>
      </nav>
      <div class="snap-topbar-right">
        <div class="snap-meta" id="snap-header-meta" data-testid="snapshot-meta"></div>
        <button type="button" class="theme-toggle-btn" id="snap-theme-toggle" data-testid="snap-theme-toggle" aria-pressed="false" aria-label="Toggle dark mode">Dark</button>
      </div>
    </div>
  </header>

  <main class="container">
    <!-- Section 1: Synchronized Multi-Pane Charts -->
    <section id="charts" class="section" aria-label="Synchronized multi-pane comparison charts">
      <div>
        <h1 class="section-title">Synchronized Multi-Pane Line Charts</h1>
        <p class="section-sub" id="charts-subtitle"></p>
      </div>

      <div class="controls-bar" data-testid="snapshot-display-controls">
        <div class="controls-row">
          <div class="seg-group" role="group" aria-label="Timeframe presets" id="tf-group"></div>
          <button type="button" class="toggle-btn" id="btn-fair" data-testid="snap-toggle-fair"></button>
          <button type="button" class="toggle-btn" id="btn-multi-y" data-testid="snap-toggle-multiy"></button>
          <button type="button" class="toggle-btn" id="btn-guid-overlay" data-testid="snap-toggle-guidance" style="display:none;"></button>
          <div style="margin-left:auto; display:flex; align-items:center; gap:8px;" id="solo-wrap"></div>
        </div>
        <div class="controls-row" id="peer-legend-row" style="padding-top:8px; border-top:1px solid #F1F5F9;"></div>
        <div class="zoom-bar" id="zoom-bar"></div>
      </div>

      <nav class="pane-jump-strip" id="pane-jump-strip" aria-label="Jump to chart pane"></nav>
      <div class="pane-stack" id="pane-stack" data-testid="snap-pane-stack"></div>
    </section>

    <!-- Section 2: Side-by-Side Peer Matrix & Peer Strength Radar (All 8 Matrix Views) -->
    <section id="comparison" class="section" aria-label="Side-by-side peer comparison matrix and radar">
      <div>
        <h2 class="section-title">Side-by-Side Peer Matrix</h2>
        <p class="section-sub">Switch across all 8 analytical lenses or click any peer row to highlight it across charts, financials, and memos</p>
      </div>
      <div class="matrix-tab-bar" id="snap-matrix-tabs" data-testid="snap-matrix-tabs" role="tablist" aria-label="Peer comparison matrix views"></div>

      <div id="snap-matrix-panel-metrics" role="tabpanel" aria-labelledby="snap-tab-metrics">
        <div class="matrix-split" data-testid="snap-matrix-split">
          <div class="card">
            <div class="table-scroll" id="matrix-table-wrap"></div>
          </div>
          <div class="card" style="padding:16px; display:flex; flex-direction:column;" data-testid="snap-radar-panel">
            <div style="display:flex; align-items:baseline; justify-content:space-between; gap:8px;">
              <h3 style="margin:0; font-size:15px; font-weight:700;">Peer Strength Radar</h3>
              <span class="mono" style="font-size:11px; color:var(--text-muted);">0–100 Peer Scale</span>
            </div>
            <p style="margin:3px 0 10px; font-size:12px; color:var(--text-muted);">Relative 0–100 normalization across Revenue Growth, OPM, Net Profit Margin, and EPS Growth.</p>
            <div id="radar-legend" style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:6px;"></div>
            <div id="radar-svg-wrap" style="flex:1; min-height:245px; display:flex; align-items:center; justify-content:center;"></div>
            <div class="radar-leaders" id="radar-leaders"></div>
          </div>
        </div>
      </div>

      <div class="card" id="snap-radar-matrix-panel" data-testid="snap-radar-matrix-panel" role="tabpanel" aria-labelledby="snap-tab-radar_matrix" style="margin-top:12px; display:none;">
        <div class="matrix-sub-bar">
          <h3 style="margin:0; font-size:14px; font-weight:700;">Multi-Axis Peer Radar Matrix</h3>
          <span class="mono" style="font-size:11px; color:var(--text-muted);" id="radar-matrix-weights-note">Equal 25% weights across Valuation · Return on Capital · Margin Trends · Guidance Reliability</span>
        </div>
        <div class="table-scroll" id="radar-matrix-table-wrap"></div>
      </div>

      <div class="card" id="snap-scatter-panel" data-testid="snap-scatter-panel" role="tabpanel" aria-labelledby="snap-tab-scatter" style="margin-top:12px; display:none;"></div>
      <div class="card" id="snap-scenarios-panel" data-testid="snap-scenarios-panel" role="tabpanel" aria-labelledby="snap-tab-scenarios" style="margin-top:12px; display:none;"></div>
      <div class="card" id="snap-relative-panel" data-testid="snap-relative-panel" role="tabpanel" aria-labelledby="snap-tab-relative" style="margin-top:12px; display:none;"></div>
      <div class="card" id="snap-cash-wc-panel" data-testid="snap-cash-wc-panel" role="tabpanel" aria-labelledby="snap-tab-cash_wc" style="margin-top:12px; display:none;"></div>
      <div class="card" id="snap-thesis-panel" data-testid="snap-thesis-panel" role="tabpanel" aria-labelledby="snap-tab-thesis" style="margin-top:12px; display:none;"></div>
      <div class="card" id="snap-correlation-panel" data-testid="snap-correlation-panel" role="tabpanel" aria-labelledby="snap-tab-correlation" style="margin-top:12px; display:none;"></div>
    </section>

    <!-- Section 3: Management Guidance (Read-Only) -->
    <section id="guidance" class="section" aria-label="Management guidance read-only tracker">
      <div>
        <h2 class="section-title">Management Guidance &amp; Revision Tracker</h2>
        <p class="section-sub">Read-only snapshot of 4-quarter reliability heatmaps, actual-vs-midpoint drift trends, unit drivers, and Q1→Q4 revision trails</p>
      </div>
      <div class="peer-cards-grid" id="guidance-peer-cards"></div>
      <div class="card" style="margin-top:12px;" id="guidance-workbench"></div>
    </section>

    <!-- Section 4: Screener-Style Financial Statements (Read-Only) -->
    <section id="financials" class="section" aria-label="Screener-style financial statements">
      <div style="display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px;">
        <div>
          <h2 class="section-title">Screener-Style Financial Statements</h2>
          <p class="section-sub">1st-level statement items captured at snapshot time · All figures in ₹ Crores unless specified</p>
        </div>
        <div class="seg-group" id="fin-peer-tabs" role="tablist" aria-label="Select company financial statements"></div>
      </div>
      <div class="card" style="margin-top:12px;" id="fin-card"></div>
    </section>
  </main>

  <footer class="snap-footer">
    <div class="container footer-inner">
      <span id="snap-footer-left"></span>
      <span>Read-only offline snapshot generated by EquityPeerPace · Zero network calls</span>
    </div>
  </footer>

  <div class="floating-tooltip" id="floating-tooltip" role="status" aria-live="polite"></div>

  <div class="drawer-backdrop" id="trail-drawer" role="dialog" aria-modal="true" aria-label="Revision trail details">
    <div class="drawer-panel">
      <div class="drawer-head">
        <div>
          <h3 style="margin:0; font-size:15px; font-weight:700;" id="drawer-title"></h3>
          <div style="font-size:12px; color:var(--text-muted); margin-top:2px;" id="drawer-sub"></div>
        </div>
        <button type="button" class="toggle-btn" id="drawer-close-btn" aria-label="Close revision trail">Close</button>
      </div>
      <div class="drawer-body" id="drawer-body"></div>
    </div>
  </div>
`;
