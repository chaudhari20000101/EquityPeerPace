export const SNAPSHOT_CLIENT_CORE_JS = `
  (function () {
    'use strict';

    var rawEl = document.getElementById('equitypeerpace-snapshot-data');
    if (!rawEl) return;
    var DATA = JSON.parse(rawEl.textContent || '{}');
    if (!DATA || !Array.isArray(DATA.peers) || DATA.peers.length === 0) return;

    var SVG_NS = 'http://www.w3.org/2000/svg';
    var ORDERED_DRIFT_METRICS = ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings', 'gross_npa', 'net_npa', 'inventory_days'];
    var LOWER_BETTER_METRICS = { borrowings: true, gross_npa: true, net_npa: true, inventory_days: true };
    var GUIDANCE_METRIC_LABELS = {
      sales: 'Sales / Revenue',
      opm: 'OPM / NIM %',
      ebitda: 'EBITDA',
      net_profit: 'Net Profit (PAT)',
      eps: 'EPS',
      capex: 'Capex',
      borrowings: 'Borrowings / Debt',
      gross_npa: 'Gross NPA %',
      net_npa: 'Net NPA %',
      inventory_days: 'Inventory Days',
    };
    var GUIDANCE_SOURCE_LABELS = {
      concall: 'Concall',
      presentation: 'Presentation',
      business_update: 'Business Update',
      quarterly_report: 'Quarterly Report',
      annual_report: 'Annual Report',
      exchange_filing: 'Exchange Filing',
      other: 'Disclosure',
    };
    function fmtGuidanceMetricLabel(m) {
      return GUIDANCE_METRIC_LABELS[m] || String(m || '').replace(/_/g, ' ').toUpperCase();
    }
    function fmtGuidanceSourceLabel(t) {
      return GUIDANCE_SOURCE_LABELS[t] || t || '';
    }
    function fmtSpeakerText(obj) {
      if (!obj) return 'Management';
      if (obj.speakerName) {
        return obj.speakerDesignation ? obj.speakerName + ' (' + obj.speakerDesignation + ')' : obj.speakerName;
      }
      return obj.speaker || 'Management';
    }

    function el(tag, attrs, text) {
      var node = document.createElement(tag);
      if (attrs) {
        Object.keys(attrs).forEach(function (k) {
          var v = attrs[k];
          if (v === undefined || v === null) return;
          if (k === 'className') node.className = v;
          else if (k === 'style' && typeof v === 'object') {
            Object.keys(v).forEach(function (sk) { node.style[sk] = v[sk]; });
          } else if (k.indexOf('on') === 0 && typeof v === 'function') {
            node.addEventListener(k.slice(2).toLowerCase(), v);
          } else {
            node.setAttribute(k, String(v));
          }
        });
      }
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }

    function svgEl(tag, attrs, text) {
      var node = document.createElementNS(SVG_NS, tag);
      if (attrs) {
        Object.keys(attrs).forEach(function (k) {
          if (attrs[k] !== undefined && attrs[k] !== null) {
            node.setAttribute(k, String(attrs[k]));
          }
        });
      }
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }

    function clear(node) {
      while (node && node.firstChild) node.removeChild(node.firstChild);
    }

    function safeUrl(u) {
      if (!u || typeof u !== 'string') return null;
      return /^https?:\\/\\//i.test(u) ? u : null;
    }

    function fmtInrNum(v, decimals) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      try {
        return Number(v).toLocaleString('en-IN', {
          minimumFractionDigits: decimals || 0,
          maximumFractionDigits: decimals || 0,
        });
      } catch (e) {
        return Number(v).toFixed(decimals || 0);
      }
    }
    function fmtCr(v, dec) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var sign = v < 0 ? '-' : '';
      return sign + '₹' + fmtInrNum(Math.abs(v), dec || 0) + ' Cr';
    }
    function fmtPrice(v, dec) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var sign = v < 0 ? '-' : '';
      return sign + '₹' + fmtInrNum(Math.abs(v), dec === undefined ? 1 : dec);
    }
    function fmtPct(v, dec, signed) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      var sign = signed && v > 0 ? '+' : '';
      return sign + Number(v).toFixed(dec === undefined ? 1 : dec) + '%';
    }
    function fmtMult(v) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      return Number(v).toFixed(1) + 'x';
    }
    function fmtMetricVal(v, unit, fair) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      if (fair) return fmtPct(v, 1, true);
      if (unit === 'INR') return fmtPrice(v, 1);
      if (unit === 'Cr') return fmtCr(v, 0);
      if (unit === '%') return fmtPct(v, 1, false);
      if (unit === 'days') return fmtInrNum(v, 0) + ' d';
      if (unit === 'count') return fmtInrNum(Math.round(v), 0);
      return fmtMult(v);
    }
    function fmtAxisTick(v, unit, fair) {
      if (!isFinite(v)) return '';
      if (fair) return (v > 0 ? '+' : '') + Math.round(v) + '%';
      if (unit === '%') return Math.round(v) + '%';
      if (unit === 'x') return Math.round(v) + 'x';
      if (unit === 'days') return Math.round(v) + 'd';
      if (Math.abs(v) >= 1000000) return (v / 1000000).toFixed(1) + 'M';
      if (Math.abs(v) >= 10000) return (v / 1000).toFixed(0) + 'k';
      if (Math.abs(v) >= 1000) return (v / 1000).toFixed(1) + 'k';
      return String(Math.round(v));
    }
    var MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    function fmtShortDate(iso) {
      if (!iso || iso.length < 7) return iso || '';
      var parts = iso.split('-');
      var m = parseInt(parts[1], 10) - 1;
      return (MONTHS[m] || '') + " '" + parts[0].slice(-2);
    }
    function fmtFullDate(iso) {
      if (!iso || iso.length < 10) return iso || '';
      var parts = iso.split('-');
      var m = parseInt(parts[1], 10) - 1;
      return parseInt(parts[2], 10) + ' ' + (MONTHS[m] || '') + ' ' + parts[0];
    }

    function computeWindowForTimeframe(tf) {
      var ts = DATA.timeline.timestamps || [];
      var n = ts.length;
      if (n <= 1) return { start: 0, end: Math.max(0, n - 1) };
      if (tf === 'max' || tf === '5y') return { start: 0, end: n - 1 };
      var quarterMs = (365.25 / 4) * 24 * 60 * 60 * 1000;
      var pastQuarters = tf === '1y' ? 4 : 13;
      var anchorIdx = DATA.timeline.latestHistoricalIndex || (n - 1);
      var anchorMs = ts[anchorIdx];
      var startCutoff = anchorMs - pastQuarters * quarterMs;
      var endCutoff = anchorMs + 4 * quarterMs;
      var start = 0;
      for (var i = 0; i < n; i++) {
        if (ts[i] >= startCutoff) { start = i; break; }
      }
      var end = anchorIdx;
      for (var j = anchorIdx; j < n; j++) {
        if (ts[j] <= endCutoff) { end = j; } else { break; }
      }
      return { start: start, end: end };
    }

    var initWin = computeWindowForTimeframe(DATA.meta.initialTimeframe || '3y');
    var state = {
      timeframe: DATA.meta.initialTimeframe || '3y',
      zoomStart: initWin.start,
      zoomEnd: initWin.end,
      fairComparison: !!DATA.meta.initialFairComparison,
      multiYAxis: !!DATA.meta.initialMultiYAxis,
      showGuidanceOverlay: !!DATA.meta.initialShowGuidanceOverlay,
      focalTicker: DATA.meta.initialFocalTicker || DATA.peers[0].ticker,
      soloTicker: DATA.meta.initialSoloTicker || null,
      hiddenSet: new Set(DATA.meta.initialHiddenTickers || []),
      hoveredIdx: null,
      driftVisible: new Set(ORDERED_DRIFT_METRICS),
      guidanceTab: 'ranges',
      finSection: 'quarters',
      drawerEntry: null,
      matrixTab: 'metrics',
      scatterPresetId: 'pe_sales_yoy',
      scenarioMode: 'pe',
      relativeMetric: 'val_q_pe',
      relativeLookback: '5y',
      relativeA: DATA.peers[0].ticker,
      relativeB: (DATA.peers[1] || DATA.peers[0]).ticker,
      corrWindow: '1Y',
      corrOrder: 'basket',
    };

    var peerByTicker = {};
    DATA.peers.forEach(function (p) { peerByTicker[p.ticker] = p; });

    function getVisiblePeers() {
      if (state.soloTicker && DATA.peers.length > 1 && peerByTicker[state.soloTicker]) {
        return [peerByTicker[state.soloTicker]];
      }
      var list = DATA.peers.filter(function (p) { return !state.hiddenSet.has(p.ticker); });
      return list.length > 0 ? list : [DATA.peers[0]];
    }

    var snapDateStr = (function () {
      try {
        return new Date(DATA.exportedAt).toLocaleDateString('en-IN', {
          day: 'numeric', month: 'short', year: 'numeric',
        });
      } catch (e) { return String(DATA.exportedAt).slice(0, 10); }
    })();
    var headerMeta = document.getElementById('snap-header-meta');
    headerMeta.appendChild(el('span', null, 'Read-Only Snapshot · ' + DATA.peers.length + (DATA.peers.length === 1 ? ' Peer' : ' Peers')));
    headerMeta.appendChild(el('span', { className: 'snap-meta-date' }, ' · ' + snapDateStr));
    document.getElementById('snap-footer-left').textContent =
      'EquityPeerPace Read-Only Snapshot · ' + DATA.meta.tickers.join(', ') + ' · Captured ' + snapDateStr;

    var themeBtn = document.getElementById('snap-theme-toggle');
    var THEME_KEY = 'equitypeerpace.snapshot.theme';
    function applySnapTheme(theme) {
      var mode = theme === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', mode);
      if (themeBtn) {
        themeBtn.textContent = mode === 'dark' ? 'Light' : 'Dark';
        themeBtn.setAttribute('aria-pressed', String(mode === 'dark'));
        themeBtn.setAttribute('aria-label', mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      }
    }
    var initialTheme = 'light';
    try {
      var storedTheme = window.localStorage.getItem(THEME_KEY);
      if (storedTheme === 'dark' || storedTheme === 'light') {
        initialTheme = storedTheme;
      } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        initialTheme = 'dark';
      }
    } catch (e) {}
    applySnapTheme(initialTheme);
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applySnapTheme(next);
        try { window.localStorage.setItem(THEME_KEY, next); } catch (e) {}
      });
    }

    var tooltipEl = document.getElementById('floating-tooltip');
    function hideTooltip() { tooltipEl.style.display = 'none'; }
    function showTooltip(clientX, clientY, buildFn) {
      clear(tooltipEl);
      buildFn(tooltipEl);
      if (!tooltipEl.firstChild) { hideTooltip(); return; }
      tooltipEl.style.display = 'block';
      var rect = tooltipEl.getBoundingClientRect();
      var x = clientX + 16;
      var y = clientY - 12;
      if (x + rect.width > window.innerWidth - 12) x = clientX - rect.width - 16;
      if (y + rect.height > window.innerHeight - 12) y = window.innerHeight - rect.height - 12;
      if (y < 12) y = 12;
      if (x < 12) x = 12;
      tooltipEl.style.left = x + 'px';
      tooltipEl.style.top = y + 'px';
    }
`;
