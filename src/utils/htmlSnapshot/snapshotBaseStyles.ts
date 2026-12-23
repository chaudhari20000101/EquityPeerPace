export const SNAPSHOT_BASE_CSS = `
    *, *::before, *::after { box-sizing: border-box; }
    :root {
      --bg: #F8FAFC;
      --surface: #FFFFFF;
      --surface-subtle: #F8FAFC;
      --border: #E2E8F0;
      --border-strong: #CBD5E1;
      --text: #0F172A;
      --text-secondary: #334155;
      --text-muted: #64748B;
      --accent: #2563EB;
      --accent-dark: #1D4ED8;
      --accent-soft: #EFF6FF;
      --indigo: #4338CA;
      --emerald: #059669;
      --emerald-bg: #ECFDF5;
      --emerald-border: #A7F3D0;
      --red: #DC2626;
      --red-bg: #FEF2F2;
      --red-border: #FECACA;
      --amber: #D97706;
      --font-sans: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
      overflow-x: clip;
    }
    .mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
    .container { max-width: 1440px; margin: 0 auto; padding: 0 20px; }
    @media (max-width: 640px) { .container { padding: 0 14px; } }

    /* Sticky 3-Zone Top Bar */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 40;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border);
    }
    .topbar-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
      height: 56px;
    }
    .brand {
      font-size: 18px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--text);
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .nav-links {
      display: flex;
      align-items: center;
      gap: 22px;
      overflow-x: auto;
    }
    .nav-links a {
      font-size: 13px;
      font-weight: 500;
      color: var(--text-secondary);
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
      padding: 4px 0;
      border-bottom: 2px solid transparent;
      transition: color 0.15s, border-color 0.15s;
    }
    .nav-links a:hover { color: var(--text); border-bottom-color: var(--accent); }
    .snap-meta {
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      flex-shrink: 0;
      text-align: right;
    }
    @media (max-width: 860px) { .nav-links { display: none; } }
    @media (max-width: 520px) { .snap-meta-date { display: none; } }

    /* Main Content Layout */
    main { padding: 20px 0 48px; }
    .section { margin-top: 32px; scroll-margin-top: 72px; }
    .section:first-child { margin-top: 0; }
    .section-title {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: var(--text);
    }
    .section-sub {
      margin: 3px 0 0;
      font-size: 12px;
      color: var(--text-muted);
    }

    /* Card Surface */
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
    }
    .card-header {
      padding: 12px 16px;
      border-bottom: 1px solid #F1F5F9;
      background: #F8FAFC;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .card-body { padding: 14px 16px; }

    /* Display Controls Bar */
    .controls-bar {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-top: 14px;
    }
    .controls-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .seg-group {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 3px;
      background: #F1F5F9;
      border-radius: 6px;
    }
    .seg-btn {
      border: 0;
      background: transparent;
      color: #475569;
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 600;
      padding: 5px 11px;
      border-radius: 4px;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s, color 0.15s;
    }
    .seg-btn:hover { color: var(--text); }
    .seg-btn.active {
      background: #FFFFFF;
      color: var(--text);
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }
    .toggle-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      height: 32px;
      padding: 0 12px;
      font-family: var(--font-sans);
      font-size: 12px;
      font-weight: 500;
      border-radius: 6px;
      border: 1px solid var(--border-strong);
      background: #FFFFFF;
      color: var(--text-secondary);
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
    }
    .toggle-btn:hover:not(:disabled) { background: #F8FAFC; }
    .toggle-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .toggle-btn.active-blue { background: var(--accent-dark); border-color: var(--accent-dark); color: #FFFFFF; }
    .toggle-btn.active-indigo { background: var(--indigo); border-color: var(--indigo); color: #FFFFFF; }
    .toggle-btn.active-soft { background: var(--accent-soft); border-color: var(--accent); color: #1E3A8A; font-weight: 600; }
    .toggle-btn.active-dark { background: #0F172A; border-color: #0F172A; color: #FFFFFF; }

    .peer-legend-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 0;
      background: transparent;
      padding: 3px 6px;
      border-radius: 4px;
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 600;
      color: var(--text);
      cursor: pointer;
      white-space: nowrap;
      transition: opacity 0.15s, background 0.15s;
    }
    .peer-legend-btn:hover { background: #F1F5F9; }
    .peer-legend-btn.is-hidden { opacity: 0.35; text-decoration: line-through; }
    .swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; flex-shrink: 0; }
    .swatch-line { width: 12px; height: 2.5px; border-radius: 1px; display: inline-block; flex-shrink: 0; }

    select.clean-select {
      height: 30px;
      padding: 0 10px;
      border: 1px solid var(--border-strong);
      border-radius: 6px;
      background: #FFFFFF;
      color: var(--text);
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    /* Timeline Zoom Bar */
    .zoom-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      padding-top: 10px;
      border-top: 1px solid #F1F5F9;
      font-size: 12px;
      color: var(--text-muted);
    }
    .zoom-sliders {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 14px;
      flex: 1 1 280px;
      min-width: 0;
    }
    .zoom-slider-item {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1 1 140px;
      min-width: 120px;
    }
    .zoom-sliders input[type="range"] {
      flex: 1;
      min-width: 0;
      width: 100%;
      accent-color: var(--accent);
      cursor: pointer;
    }

    /* Pane Quick-Jump Strip */
    .pane-jump-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      overflow-x: auto;
      padding: 8px 0 2px;
      margin-top: 6px;
    }
    .pane-jump-link {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      font-size: 11.5px;
      font-weight: 500;
      color: #475569;
      background: #FFFFFF;
      border: 1px solid var(--border);
      border-radius: 5px;
      text-decoration: none;
      white-space: nowrap;
      flex-shrink: 0;
      transition: border-color 0.15s, color 0.15s, background 0.15s;
    }
    .pane-jump-link:hover { border-color: var(--accent); color: var(--accent-dark); background: var(--accent-soft); }
`;
