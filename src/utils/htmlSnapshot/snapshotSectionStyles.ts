export const SNAPSHOT_SECTION_CSS = `
    /* Chart Pane Stack */
    .pane-stack { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
    .pane-card { scroll-margin-top: 72px; }
    .pane-title { font-size: 13px; font-weight: 700; color: var(--text); }
    .pane-idx { font-family: var(--font-mono); font-size: 11px; font-weight: 600; color: #94A3B8; margin-right: 6px; }
    .pane-subtitle { font-size: 11.5px; color: var(--text-muted); }
    .chart-wrap { position: relative; width: 100%; padding: 8px 10px 6px; }
    .chart-svg { display: block; width: 100%; user-select: none; }
    .chart-empty {
      padding: 36px 16px;
      text-align: center;
      font-size: 12px;
      color: var(--text-muted);
    }

    /* Floating Chart Tooltip */
    .floating-tooltip {
      position: fixed;
      z-index: 80;
      pointer-events: none;
      background: rgba(255, 255, 255, 0.98);
      border: 1px solid var(--border);
      border-radius: 6px;
      box-shadow: 0 10px 24px rgba(15, 23, 42, 0.12);
      padding: 10px 12px;
      min-width: 220px;
      max-width: 310px;
      font-size: 12px;
      display: none;
    }
    .tt-head {
      font-weight: 700;
      color: var(--text);
      padding-bottom: 6px;
      margin-bottom: 6px;
      border-bottom: 1px solid #F1F5F9;
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .tt-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      padding: 2px 0;
    }
    .tt-left { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: var(--text); }
    .tt-val { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 600; color: var(--text); text-align: right; }
    .tt-sub { font-size: 11px; color: var(--text-muted); font-family: var(--font-mono); }

    /* Peer Matrix + Radar Split */
    .matrix-split {
      display: grid;
      grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
      gap: 16px;
      margin-top: 12px;
      align-items: stretch;
    }
    @media (max-width: 1024px) { .matrix-split { grid-template-columns: 1fr; } }
    .table-scroll { width: 100%; overflow-x: auto; }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    table.data-table th {
      text-align: right;
      padding: 9px 9px;
      font-size: 11px;
      font-weight: 600;
      color: #475569;
      background: #F8FAFC;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }
    table.data-table th:first-child, table.data-table td:first-child { text-align: left; }
    table.data-table td {
      padding: 9px 9px;
      border-bottom: 1px solid #F1F5F9;
      text-align: right;
      white-space: nowrap;
      color: var(--text-secondary);
    }
    table.data-table tbody tr { transition: background 0.12s; }
    table.data-table tbody tr.clickable { cursor: pointer; }
    table.data-table tbody tr:hover { background: #F8FAFC; }
    table.data-table tbody tr.is-focal { background: rgba(239, 246, 255, 0.72); }
    table.data-table td.sticky-col, table.data-table th.sticky-col {
      position: sticky;
      left: 0;
      z-index: 2;
      background: #FFFFFF;
      border-right: 1px solid #F1F5F9;
      max-width: 190px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    table.data-table th.sticky-col { background: #F8FAFC; z-index: 3; }

    /* Radar Footer */
    .radar-leaders {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 16px;
      padding-top: 12px;
      margin-top: 8px;
      border-top: 1px solid #F1F5F9;
      font-size: 11.5px;
    }
    @media (max-width: 560px) { .radar-leaders { grid-template-columns: 1fr; } }
    .radar-leader-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

    /* Guidance Cards & Heatmap */
    .peer-cards-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-top: 12px;
    }
    @media (max-width: 1024px) { .peer-cards-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 560px) { .peer-cards-grid { grid-template-columns: 1fr; } }
    .peer-card-btn {
      text-align: left;
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px 14px;
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
      font-family: var(--font-sans);
    }
    .peer-card-btn:hover { border-color: var(--border-strong); }
    .peer-card-btn.selected { border-color: var(--accent); background: #F8FAFF; box-shadow: 0 0 0 1px rgba(37,99,235,0.2); }

    .heatmap-grid {
      display: grid;
      grid-template-columns: 150px repeat(4, minmax(120px, 1fr)) 92px;
      gap: 8px;
      align-items: center;
    }
    .hm-cell {
      border: 1px solid var(--border);
      border-radius: 5px;
      padding: 8px 10px;
      font-size: 11.5px;
      background: #F8FAFC;
      min-height: 54px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .hm-cell.clickable { cursor: pointer; }
    .hm-cell.clickable:hover { filter: brightness(0.98); }
    .hm-cell.beat { background: var(--emerald-bg); border-color: var(--emerald-border); color: #065F46; }
    .hm-cell.in_range { background: var(--accent-soft); border-color: #BFDBFE; color: #1E40AF; }
    .hm-cell.missed { background: var(--red-bg); border-color: var(--red-border); color: #991B1B; }

    /* Tabs */
    .tab-bar {
      display: flex;
      align-items: center;
      gap: 18px;
      border-bottom: 1px solid var(--border);
      padding: 0 16px;
      overflow-x: auto;
      background: #FFFFFF;
    }
    .tab-btn {
      border: 0;
      border-bottom: 2px solid transparent;
      background: transparent;
      padding: 11px 2px;
      font-family: var(--font-sans);
      font-size: 12.5px;
      font-weight: 600;
      color: var(--text-muted);
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .tab-btn:hover { color: var(--text); }
    .tab-btn.active { color: var(--accent-dark); border-bottom-color: var(--accent-dark); }

    /* Ratios Strip */
    .ratios-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(135px, 1fr));
      gap: 10px;
      padding: 12px 16px;
      border-bottom: 1px solid #F1F5F9;
      background: #FAFCFF;
    }
    .ratio-item-label { font-size: 11px; color: var(--text-muted); }
    .ratio-item-val { font-family: var(--font-mono); font-size: 13px; font-weight: 700; color: var(--text); }

    /* Read-Only Revision Trail Drawer */
    .drawer-backdrop {
      position: fixed;
      inset: 0;
      z-index: 90;
      background: rgba(15, 23, 42, 0.38);
      display: none;
      justify-content: flex-end;
    }
    .drawer-backdrop.open { display: flex; }
    .drawer-panel {
      width: min(520px, 100vw);
      height: 100%;
      background: #FFFFFF;
      border-left: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .drawer-head {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .drawer-body {
      flex: 1;
      overflow-y: auto;
      padding: 16px 20px 28px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .rev-item {
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px;
      background: #F8FAFC;
      font-size: 12.5px;
    }

    /* Footer */
    footer.snap-footer {
      border-top: 1px solid var(--border);
      background: #FFFFFF;
      padding: 16px 0;
      font-size: 12px;
      color: var(--text-muted);
    }
    .footer-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    a.ext-link { color: var(--accent-dark); text-decoration: none; font-weight: 500; }
    a.ext-link:hover { text-decoration: underline; }
    .text-pos { color: var(--emerald); }
    .text-neg { color: var(--red); }
    .text-blue { color: var(--accent-dark); }
`;
