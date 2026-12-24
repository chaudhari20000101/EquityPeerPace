export const SNAPSHOT_THEME_AND_PRINT_CSS = `
    /* Dark Mode Palette & Component Overrides */
    .snap-topbar-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }
    .theme-toggle-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 30px;
      padding: 0 10px;
      border: 1px solid var(--border-strong);
      border-radius: 6px;
      background: var(--surface);
      color: var(--text-secondary);
      font-family: var(--font-sans);
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
    }
    .theme-toggle-btn:hover { background: var(--surface-subtle); color: var(--text); }
    .theme-toggle-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

    :root[data-theme="dark"] {
      color-scheme: dark;
      --bg: #020617;
      --surface: #0F172A;
      --surface-subtle: #1E293B;
      --border: #1E293B;
      --border-strong: #334155;
      --text: #F1F5F9;
      --text-secondary: #CBD5E1;
      --text-muted: #94A3B8;
      --accent: #3B82F6;
      --accent-dark: #60A5FA;
      --accent-soft: rgba(37, 99, 235, 0.2);
      --emerald: #34D399;
      --emerald-bg: rgba(6, 78, 59, 0.45);
      --emerald-border: #065F46;
      --red: #F87171;
      --red-bg: rgba(127, 29, 29, 0.45);
      --red-border: #991B1B;
      --amber: #FBBF24;
    }
    :root[data-theme="dark"] .topbar { background: rgba(15, 23, 42, 0.94); }
    :root[data-theme="dark"] .card-header,
    :root[data-theme="dark"] .matrix-sub-bar,
    :root[data-theme="dark"] .ratios-strip { background: #131E33; border-bottom-color: var(--border); }
    :root[data-theme="dark"] .seg-group { background: #1E293B; }
    :root[data-theme="dark"] .seg-btn { color: #94A3B8; }
    :root[data-theme="dark"] .seg-btn:hover { color: #F1F5F9; }
    :root[data-theme="dark"] .seg-btn.active { background: #0F172A; color: #F8FAFC; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45); }
    :root[data-theme="dark"] .toggle-btn,
    :root[data-theme="dark"] .clean-select,
    :root[data-theme="dark"] .pane-jump-link,
    :root[data-theme="dark"] .tab-bar,
    :root[data-theme="dark"] .peer-card-btn,
    :root[data-theme="dark"] .drawer-panel,
    :root[data-theme="dark"] footer.snap-footer,
    :root[data-theme="dark"] .thesis-card {
      background: var(--surface);
      color: var(--text-secondary);
      border-color: var(--border-strong);
    }
    :root[data-theme="dark"] .toggle-btn:hover:not(:disabled),
    :root[data-theme="dark"] .peer-legend-btn:hover,
    :root[data-theme="dark"] table.data-table tbody tr:hover { background: #1E293B; }
    :root[data-theme="dark"] .toggle-btn.active-blue { background: #2563EB; border-color: #2563EB; color: #FFFFFF; }
    :root[data-theme="dark"] .toggle-btn.active-indigo { background: #4F46E5; border-color: #4F46E5; color: #FFFFFF; }
    :root[data-theme="dark"] .toggle-btn.active-soft { background: var(--accent-soft); border-color: var(--accent); color: #BFDBFE; }
    :root[data-theme="dark"] .toggle-btn.active-dark { background: #E2E8F0; border-color: #E2E8F0; color: #0F172A; }
    :root[data-theme="dark"] .zoom-bar,
    :root[data-theme="dark"] .tt-head,
    :root[data-theme="dark"] .radar-leaders,
    :root[data-theme="dark"] .kpi-grid { border-color: var(--border); }
    :root[data-theme="dark"] #peer-legend-row { border-top-color: var(--border) !important; }
    :root[data-theme="dark"] .floating-tooltip { background: rgba(15, 23, 42, 0.98); box-shadow: 0 12px 28px rgba(0, 0, 0, 0.5); }
    :root[data-theme="dark"] table.data-table th { background: #131E33; color: #CBD5E1; border-bottom-color: var(--border-strong); }
    :root[data-theme="dark"] table.data-table td { border-bottom-color: var(--border); }
    :root[data-theme="dark"] table.data-table td.sticky-col { background: var(--surface); border-right-color: var(--border); }
    :root[data-theme="dark"] table.data-table th.sticky-col { background: #131E33; }
    :root[data-theme="dark"] table.data-table tbody tr.is-focal,
    :root[data-theme="dark"] .peer-card-btn.selected,
    :root[data-theme="dark"] .thesis-card.is-focal { background: rgba(30, 58, 138, 0.28); border-color: var(--accent); }
    :root[data-theme="dark"] .kpi-box,
    :root[data-theme="dark"] .hm-cell,
    :root[data-theme="dark"] .rev-item,
    :root[data-theme="dark"] .badge-chip { background: #131E33; border-color: var(--border-strong); color: var(--text-secondary); }
    :root[data-theme="dark"] .hm-cell.beat,
    :root[data-theme="dark"] .badge-ideal { background: var(--emerald-bg); border-color: var(--emerald-border); color: #A7F3D0; }
    :root[data-theme="dark"] .hm-cell.in_range,
    :root[data-theme="dark"] .badge-premium { background: var(--accent-soft); border-color: #1D4ED8; color: #BFDBFE; }
    :root[data-theme="dark"] .hm-cell.missed,
    :root[data-theme="dark"] .badge-caution { background: var(--red-bg); border-color: var(--red-border); color: #FECACA; }
    :root[data-theme="dark"] .badge-cheap { background: rgba(120, 53, 15, 0.45); border-color: #92400E; color: #FDE68A; }
    :root[data-theme="dark"] .corr-diag { background: #1E293B; color: #94A3B8; }
    :root[data-theme="dark"] .corr-strong-pos { background: #065F46; color: #D1FAE5; }
    :root[data-theme="dark"] .corr-mod-pos { background: rgba(6, 95, 70, 0.72); color: #A7F3D0; }
    :root[data-theme="dark"] .corr-mild-pos { background: rgba(6, 78, 59, 0.5); color: #6EE7B7; }
    :root[data-theme="dark"] .corr-neutral { background: #1E293B; color: #CBD5E1; }
    :root[data-theme="dark"] .corr-mild-neg { background: rgba(136, 19, 55, 0.45); color: #FDA4AF; }
    :root[data-theme="dark"] .corr-mod-neg { background: rgba(136, 19, 55, 0.72); color: #FECDD3; }
    :root[data-theme="dark"] .corr-strong-neg { background: #9F1239; color: #FFE4E6; }
    :root[data-theme="dark"] .corr-missing { background: #0F172A; color: #64748B; }
    :root[data-theme="dark"] .pane-idx { color: #64748B; }
    :root[data-theme="dark"] .chart-svg text { fill: #CBD5E1; }
    :root[data-theme="dark"] .chart-svg line[stroke="#E2E8F0"],
    :root[data-theme="dark"] .chart-svg line[stroke="#F1F5F9"] { stroke: #1E293B; }

    /* Print Stylesheet */
    @media print {
      :root, :root[data-theme="dark"] {
        color-scheme: light;
        --bg: #FFFFFF;
        --surface: #FFFFFF;
        --surface-subtle: #F8FAFC;
        --border: #CBD5E1;
        --border-strong: #94A3B8;
        --text: #0F172A;
        --text-secondary: #1E293B;
        --text-muted: #475569;
        --accent: #1D4ED8;
        --accent-dark: #1E40AF;
        --accent-soft: #EFF6FF;
        --emerald: #047857;
        --emerald-bg: #ECFDF5;
        --emerald-border: #6EE7B7;
        --red: #B91C1C;
        --red-bg: #FEF2F2;
        --red-border: #FCA5A5;
      }
      @page { margin: 12mm 10mm; }
      body { background: #FFFFFF !important; color: #0F172A !important; font-size: 11px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .topbar,
      .controls-bar,
      .pane-jump-strip,
      .matrix-tab-bar,
      .tab-bar,
      .drawer-backdrop,
      .floating-tooltip,
      #snap-theme-toggle { display: none !important; }
      .container { max-width: none; padding: 0; }
      main { padding: 0; }
      .section { margin-top: 18px; break-inside: auto; }
      .card, .pane-card, .thesis-card, .kpi-box, .hm-cell, .peer-card-btn {
        break-inside: avoid;
        page-break-inside: avoid;
        background: #FFFFFF !important;
        box-shadow: none !important;
        border-color: #CBD5E1 !important;
      }
      .table-scroll { overflow: visible !important; }
      table.data-table th, table.data-table td {
        position: static !important;
        padding: 5px 6px;
        font-size: 10px;
        white-space: normal;
      }
      .chart-svg { max-width: 100%; height: auto; }
      footer.snap-footer { margin-top: 16px; border-top: 1px solid #CBD5E1; background: #FFFFFF !important; }
    }
`;
