export const SNAPSHOT_MATRIX_CSS = `
    /* Extended 8-Tab Peer Matrix Controls & Panels */
    .matrix-tab-bar {
      display: flex;
      align-items: center;
      gap: 18px;
      border-bottom: 1px solid var(--border);
      padding: 0 2px;
      margin-top: 10px;
      overflow-x: auto;
    }
    .matrix-sub-bar {
      padding: 12px 16px;
      border-bottom: 1px solid #F1F5F9;
      background: #F8FAFC;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      padding: 12px 16px;
      border-bottom: 1px solid #F1F5F9;
    }
    @media (max-width: 780px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    .kpi-box {
      border: 1px solid var(--border);
      border-radius: 5px;
      padding: 8px 10px;
      background: #F8FAFC;
    }
    .kpi-label { font-size: 11px; color: var(--text-muted); }
    .kpi-value { font-family: var(--font-mono); font-size: 14px; font-weight: 700; color: var(--text); margin-top: 2px; }
    .badge-chip {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      border: 1px solid var(--border);
      background: #F8FAFC;
      color: var(--text-secondary);
      white-space: nowrap;
    }
    .badge-ideal { background: var(--emerald-bg); border-color: var(--emerald-border); color: #065F46; }
    .badge-premium { background: var(--accent-soft); border-color: #BFDBFE; color: #1E40AF; }
    .badge-cheap { background: #FFFBEB; border-color: #FDE68A; color: #92400E; }
    .badge-caution { background: var(--red-bg); border-color: var(--red-border); color: #991B1B; }

    .thesis-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      padding: 14px 16px;
    }
    @media (max-width: 900px) { .thesis-grid { grid-template-columns: 1fr; } }
    .thesis-card {
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px 14px;
      background: #FFFFFF;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .thesis-card.is-focal {
      border-color: var(--accent);
      background: #F8FAFF;
      box-shadow: 0 0 0 1px rgba(37,99,235,0.16);
    }
    .thesis-block-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--text-muted);
      margin-bottom: 2px;
    }
    .thesis-block-text {
      font-size: 12.5px;
      color: var(--text-secondary);
      white-space: pre-wrap;
      line-height: 1.45;
    }
    .corr-cell {
      text-align: center !important;
      font-family: var(--font-mono);
      font-size: 11.5px;
      font-weight: 600;
      min-width: 62px;
    }
    .corr-diag { background: #F1F5F9; color: #64748B; }
    .corr-strong-pos { background: #A7F3D0; color: #064E3B; }
    .corr-mod-pos { background: #D1FAE5; color: #065F46; }
    .corr-mild-pos { background: #ECFDF5; color: #047857; }
    .corr-neutral { background: #F8FAFC; color: #334155; }
    .corr-mild-neg { background: #FFF1F2; color: #9F1239; }
    .corr-mod-neg { background: #FFE4E6; color: #881337; }
    .corr-strong-neg { background: #FECDD3; color: #881337; }
    .corr-missing { background: #FFFFFF; color: #94A3B8; }
`;
