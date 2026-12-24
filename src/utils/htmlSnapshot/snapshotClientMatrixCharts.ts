export const SNAPSHOT_CLIENT_MATRIX_CHARTS_JS = `
    function renderSnapScatterPanel() {
      var panel = document.getElementById('snap-scatter-panel');
      if (!panel) return;
      clear(panel);
      var ext = DATA.matrixExtended;
      var presets = (ext && ext.scatterPresets) || [];
      if (presets.length === 0) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'No Valuation vs Growth scatter data captured.'));
        return;
      }
      var activePreset = presets.find(function (pr) { return pr.id === state.scatterPresetId; }) || presets[0];
      var res = activePreset.result || {};

      var topBar = el('div', { className: 'matrix-sub-bar' });
      var leftTitle = el('div');
      leftTitle.appendChild(el('h3', { style: { margin: '0', fontSize: '14px', fontWeight: '700' } }, 'Valuation vs Growth Scatter'));
      leftTitle.appendChild(el('div', { style: { fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' } }, (res.xDef ? res.xDef.label : '') + ' vs ' + (res.yDef ? res.yDef.label : '') + ' · Median crosshairs'));
      topBar.appendChild(leftTitle);

      var seg = el('div', { className: 'seg-group' });
      presets.forEach(function (pr) {
        seg.appendChild(el('button', {
          type: 'button',
          className: 'seg-btn' + (activePreset.id === pr.id ? ' active' : ''),
          'aria-pressed': String(activePreset.id === pr.id),
          onClick: function () { state.scatterPresetId = pr.id; renderSnapScatterPanel(); },
        }, pr.label));
      });
      topBar.appendChild(seg);
      panel.appendChild(topBar);

      var pts = res.points || [];
      if (pts.length === 0) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'Insufficient overlapping valuation/growth data for this lens.'));
        return;
      }

      var split = el('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0, 7fr) minmax(0, 5fr)', gap: '16px', padding: '14px 16px' } });
      if (window.innerWidth < 960) split.style.gridTemplateColumns = '1fr';

      var svgW = 540;
      var svgH = 310;
      var pad = { t: 24, r: 28, b: 40, l: 52 };
      var pw = svgW - pad.l - pad.r;
      var ph = svgH - pad.t - pad.b;

      var xs = pts.map(function (p) { return p.x; });
      var ys = pts.map(function (p) { return p.y; });
      if (typeof res.medianX === 'number') xs.push(res.medianX);
      if (typeof res.medianY === 'number') ys.push(res.medianY);
      var minX = Math.min.apply(null, xs);
      var maxX = Math.max.apply(null, xs);
      var minY = Math.min.apply(null, ys);
      var maxY = Math.max.apply(null, ys);
      var spanX = Math.max(maxX - minX, 1);
      var spanY = Math.max(maxY - minY, 1);
      minX -= spanX * 0.14; maxX += spanX * 0.14;
      minY -= spanY * 0.14; maxY += spanY * 0.14;

      function sx(v) { return pad.l + ((v - minX) / (maxX - minX)) * pw; }
      function sy(v) { return pad.t + ph - ((v - minY) / (maxY - minY)) * ph; }

      var svg = svgEl('svg', { viewBox: '0 0 ' + svgW + ' ' + svgH, class: 'chart-svg', style: 'background:#FFFFFF; border:1px solid #F1F5F9; border-radius:6px;' });

      for (var gi = 0; gi <= 4; gi++) {
        var gx = pad.l + (pw * gi) / 4;
        var gy = pad.t + (ph * gi) / 4;
        svg.appendChild(svgEl('line', { x1: gx, y1: pad.t, x2: gx, y2: pad.t + ph, stroke: '#F1F5F9', 'stroke-width': 1 }));
        svg.appendChild(svgEl('line', { x1: pad.l, y1: gy, x2: pad.l + pw, y2: gy, stroke: '#F1F5F9', 'stroke-width': 1 }));
        var xv = minX + ((maxX - minX) * gi) / 4;
        var yv = maxY - ((maxY - minY) * gi) / 4;
        svg.appendChild(svgEl('text', { x: gx, y: pad.t + ph + 16, 'text-anchor': 'middle', fill: '#64748B', 'font-size': 10, 'font-family': 'IBM Plex Mono, monospace' }, xv.toFixed(1)));
        svg.appendChild(svgEl('text', { x: pad.l - 8, y: gy + 3, 'text-anchor': 'end', fill: '#64748B', 'font-size': 10, 'font-family': 'IBM Plex Mono, monospace' }, yv.toFixed(1)));
      }

      if (typeof res.medianX === 'number') {
        var mx = sx(res.medianX);
        svg.appendChild(svgEl('line', { x1: mx, y1: pad.t, x2: mx, y2: pad.t + ph, stroke: '#94A3B8', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 }));
      }
      if (typeof res.medianY === 'number') {
        var my = sy(res.medianY);
        svg.appendChild(svgEl('line', { x1: pad.l, y1: my, x2: pad.l + pw, y2: my, stroke: '#94A3B8', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 }));
      }

      if (res.quadrantLabels) {
        svg.appendChild(svgEl('text', { x: pad.l + 8, y: pad.t + 13, fill: '#059669', 'font-size': 10, 'font-weight': '600' }, res.quadrantLabels.topLeft));
        svg.appendChild(svgEl('text', { x: pad.l + pw - 8, y: pad.t + 13, 'text-anchor': 'end', fill: '#2563EB', 'font-size': 10, 'font-weight': '600' }, res.quadrantLabels.topRight));
      }

      pts.forEach(function (pt) {
        var peerMeta = peerByTicker[pt.ticker] || {};
        var isF = state.focalTicker === pt.ticker;
        var px = sx(pt.x);
        var py = sy(pt.y);
        var rad = isF ? 8.5 : 6.5;
        var dot = svgEl('circle', {
          cx: px, cy: py, r: rad,
          fill: peerMeta.color || '#2563EB',
          'fill-opacity': isF ? 0.92 : 0.72,
          stroke: isF ? '#0F172A' : '#FFFFFF',
          'stroke-width': isF ? 2 : 1.5,
          style: 'cursor:pointer;',
        });
        dot.addEventListener('click', function () { state.focalTicker = pt.ticker; focusPeerFromMatrix(); });
        dot.addEventListener('mousemove', function (ev) {
          showTooltip(ev.clientX, ev.clientY, function (box) {
            var h = el('div', { className: 'tt-head' });
            h.appendChild(el('span', null, pt.ticker));
            h.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)' } }, pt.quadrant));
            box.appendChild(h);
            var r1 = el('div', { className: 'tt-row' });
            r1.appendChild(el('span', null, res.xDef.shortLabel));
            r1.appendChild(el('span', { className: 'tt-val' }, Number(pt.x).toFixed(1) + res.xDef.unit));
            var r2 = el('div', { className: 'tt-row' });
            r2.appendChild(el('span', null, res.yDef.shortLabel));
            r2.appendChild(el('span', { className: 'tt-val' }, Number(pt.y).toFixed(1) + res.yDef.unit));
            box.appendChild(r1);
            box.appendChild(r2);
          });
        });
        dot.addEventListener('mouseleave', hideTooltip);
        svg.appendChild(dot);
        svg.appendChild(svgEl('text', { x: px, y: py - rad - 4, 'text-anchor': 'middle', fill: '#0F172A', 'font-size': 10, 'font-weight': isF ? '700' : '600', 'font-family': 'IBM Plex Mono, monospace' }, pt.ticker));
      });

      svg.appendChild(svgEl('text', { x: pad.l + pw / 2, y: svgH - 6, 'text-anchor': 'middle', fill: '#475569', 'font-size': 11, 'font-weight': '600' }, res.xDef ? res.xDef.label : ''));
      split.appendChild(el('div', null));
      split.firstChild.appendChild(svg);

      var tWrap = el('div', { className: 'table-scroll' });
      var tbl = el('table', { className: 'data-table' });
      var th = el('thead');
      var hrow = el('tr');
      ['Peer', res.xDef.shortLabel, res.yDef.shortLabel, 'Quadrant'].forEach(function (c) { hrow.appendChild(el('th', null, c)); });
      th.appendChild(hrow);
      tbl.appendChild(th);
      var tb = el('tbody');
      var qLabelMap = { ideal: 'Sweet Spot', premium_growth: 'Premium', cheap_slow: 'Value', caution: 'Caution' };
      var qBadgeMap = { ideal: 'badge-ideal', premium_growth: 'badge-premium', cheap_slow: 'badge-cheap', caution: 'badge-caution' };
      pts.forEach(function (pt) {
        var peerMeta = peerByTicker[pt.ticker] || {};
        var tr = el('tr', {
          className: 'clickable' + (state.focalTicker === pt.ticker ? ' is-focal' : ''),
          onClick: function () { state.focalTicker = pt.ticker; focusPeerFromMatrix(); },
        });
        var tdP = el('td');
        var nw = el('div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } });
        nw.appendChild(el('span', { className: 'swatch', style: { backgroundColor: peerMeta.color || '#2563EB' } }));
        nw.appendChild(el('span', { className: 'mono', style: { fontWeight: '700' } }, pt.ticker));
        tdP.appendChild(nw);
        tr.appendChild(tdP);
        tr.appendChild(el('td', { className: 'mono' }, Number(pt.x).toFixed(1) + res.xDef.unit));
        tr.appendChild(el('td', { className: 'mono' }, Number(pt.y).toFixed(1) + res.yDef.unit));
        var tdQ = el('td');
        tdQ.appendChild(el('span', { className: 'badge-chip ' + (qBadgeMap[pt.quadrant] || '') }, qLabelMap[pt.quadrant] || pt.quadrant));
        tr.appendChild(tdQ);
        tb.appendChild(tr);
      });
      tbl.appendChild(tb);
      tWrap.appendChild(tbl);
      split.appendChild(tWrap);
      panel.appendChild(split);
    }

    function computeRelativeSliceStats(pts, lookback) {
      if (!pts || pts.length === 0) return { points: [], stats: null };
      var maxMs = pts[pts.length - 1].ms;
      var dayMs = 86400000;
      var winMs = lookback === '1y' ? 365 * dayMs : lookback === '3y' ? 3 * 365 * dayMs : lookback === '5y' ? 5 * 365 * dayMs : null;
      var sliced = winMs !== null ? pts.filter(function (p) { return p.ms >= maxMs - winMs; }) : pts;
      var active = sliced.length >= 2 ? sliced : pts;
      var ratios = active.map(function (p) { return p.r; }).slice().sort(function (a, b) { return a - b; });
      var mid = Math.floor(ratios.length / 2);
      var median = ratios.length % 2 === 1 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2;
      var mean = ratios.reduce(function (s, v) { return s + v; }, 0) / ratios.length;
      var variance = ratios.length > 1 ? ratios.reduce(function (s, v) { return s + (v - mean) * (v - mean); }, 0) / ratios.length : 0;
      var sd = Math.sqrt(variance);
      var latest = active[active.length - 1];
      return {
        points: active,
        stats: {
          current: latest.r,
          median: median,
          upper1Sd: Math.max(0, mean + sd),
          lower1Sd: Math.max(0, mean - sd),
          zScore: sd > 1e-6 ? (latest.r - mean) / sd : null,
          pctVsMedian: median > 1e-6 ? ((latest.r - median) / median) * 100 : null,
        },
      };
    }

    function renderSnapRelativePanel() {
      var panel = document.getElementById('snap-relative-panel');
      if (!panel) return;
      clear(panel);
      var rel = DATA.matrixExtended && DATA.matrixExtended.relative;
      if (!rel || DATA.peers.length < 2) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'Add at least 2 peers to compare relative valuation multiples.'));
        return;
      }

      var bar = el('div', { className: 'matrix-sub-bar' });
      var left = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' } });
      left.appendChild(el('h3', { style: { margin: '0 6px 0 0', fontSize: '14px', fontWeight: '700' } }, 'Relative Valuation Ratio'));

      var selA = el('select', { className: 'clean-select', 'aria-label': 'Numerator ticker', onChange: function (e) { state.relativeA = e.target.value; renderSnapRelativePanel(); } });
      var selB = el('select', { className: 'clean-select', 'aria-label': 'Denominator ticker', onChange: function (e) { state.relativeB = e.target.value; renderSnapRelativePanel(); } });
      DATA.peers.slice(0, 10).forEach(function (p) {
        var oA = el('option', { value: p.ticker }, p.ticker);
        if (state.relativeA === p.ticker) oA.selected = true;
        selA.appendChild(oA);
        var oB = el('option', { value: p.ticker }, p.ticker);
        if (state.relativeB === p.ticker) oB.selected = true;
        selB.appendChild(oB);
      });
      left.appendChild(selA);
      left.appendChild(el('span', { className: 'mono', style: { color: 'var(--text-muted)' } }, '÷'));
      left.appendChild(selB);
      bar.appendChild(left);

      var right = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' } });
      var mSeg = el('div', { className: 'seg-group' });
      (rel.metrics || []).forEach(function (m) {
        mSeg.appendChild(el('button', {
          type: 'button',
          className: 'seg-btn' + (state.relativeMetric === m.value ? ' active' : ''),
          onClick: function () { state.relativeMetric = m.value; renderSnapRelativePanel(); },
        }, m.shortLabel));
      });
      var lSeg = el('div', { className: 'seg-group' });
      [['1y', '1Y'], ['3y', '3Y'], ['5y', '5Y'], ['all', 'All']].forEach(function (pair) {
        lSeg.appendChild(el('button', {
          type: 'button',
          className: 'seg-btn' + (state.relativeLookback === pair[0] ? ' active' : ''),
          onClick: function () { state.relativeLookback = pair[0]; renderSnapRelativePanel(); },
        }, pair[1]));
      });
      right.appendChild(mSeg);
      right.appendChild(lSeg);
      bar.appendChild(right);
      panel.appendChild(bar);

      var key = state.relativeMetric + '__' + state.relativeA + '__' + state.relativeB;
      var entry = rel.seriesByKey && rel.seriesByKey[key];
      if (!entry || !entry.points || entry.points.length === 0) {
        panel.appendChild(el('div', { className: 'chart-empty' }, (entry && entry.reason) || 'Select two distinct peers with overlapping multiple history.'));
        return;
      }

      var calc = computeRelativeSliceStats(entry.points, state.relativeLookback);
      var st = calc.stats;
      var kpi = el('div', { className: 'kpi-grid' });
      [
        ['Current Ratio', st.current.toFixed(2) + 'x'],
        ['Period Median', st.median.toFixed(2) + 'x'],
        ['Prem / Disc vs Med', st.pctVsMedian !== null ? ((st.pctVsMedian > 0 ? '+' : '') + st.pctVsMedian.toFixed(1) + '%') : '—'],
        ['Z-Score', st.zScore !== null ? ((st.zScore > 0 ? '+' : '') + st.zScore.toFixed(2) + 'σ') : '—'],
      ].forEach(function (item) {
        var box = el('div', { className: 'kpi-box' });
        box.appendChild(el('div', { className: 'kpi-label' }, item[0]));
        box.appendChild(el('div', { className: 'kpi-value' }, item[1]));
        kpi.appendChild(box);
      });
      panel.appendChild(kpi);

      var pts = calc.points;
      var svgW = 900;
      var svgH = 240;
      var pad = { t: 18, r: 24, b: 28, l: 48 };
      var pw = svgW - pad.l - pad.r;
      var ph = svgH - pad.t - pad.b;
      var vals = pts.map(function (p) { return p.r; }).concat([st.upper1Sd, st.lower1Sd, st.median]);
      var minV = Math.min.apply(null, vals) * 0.92;
      var maxV = Math.max.apply(null, vals) * 1.08;
      if (maxV <= minV) { minV *= 0.9; maxV = minV + 0.5; }

      function rx(i) { return pts.length > 1 ? pad.l + (i / (pts.length - 1)) * pw : pad.l + pw / 2; }
      function ry(v) { return pad.t + ph - ((v - minV) / (maxV - minV)) * ph; }

      var wrap = el('div', { className: 'chart-wrap' });
      var svg = svgEl('svg', { viewBox: '0 0 ' + svgW + ' ' + svgH, class: 'chart-svg' });
      var yTop = ry(Math.min(maxV, st.upper1Sd));
      var yBot = ry(Math.max(minV, st.lower1Sd));
      svg.appendChild(svgEl('rect', { x: pad.l, y: yTop, width: pw, height: Math.max(1, yBot - yTop), fill: 'rgba(37, 99, 235, 0.08)' }));
      svg.appendChild(svgEl('line', { x1: pad.l, y1: ry(st.median), x2: pad.l + pw, y2: ry(st.median), stroke: '#64748B', 'stroke-dasharray': '4 3', 'stroke-width': 1.2 }));

      var pathD = pts.map(function (p, idx) { return (idx === 0 ? 'M' : 'L') + rx(idx).toFixed(1) + ',' + ry(p.r).toFixed(1); }).join(' ');
      svg.appendChild(svgEl('path', { d: pathD, fill: 'none', stroke: '#1D4ED8', 'stroke-width': 2.2 }));

      [0, Math.floor((pts.length - 1) / 2), pts.length - 1].forEach(function (idx) {
        if (pts[idx]) svg.appendChild(svgEl('text', { x: rx(idx), y: svgH - 8, 'text-anchor': 'middle', fill: '#64748B', 'font-size': 10, 'font-family': 'IBM Plex Mono, monospace' }, fmtShortDate(pts[idx].d)));
      });
      svg.appendChild(svgEl('text', { x: pad.l - 6, y: ry(st.median) + 3, 'text-anchor': 'end', fill: '#475569', 'font-size': 10, 'font-family': 'IBM Plex Mono, monospace' }, st.median.toFixed(2) + 'x'));
      wrap.appendChild(svg);
      panel.appendChild(wrap);
    }
`;
