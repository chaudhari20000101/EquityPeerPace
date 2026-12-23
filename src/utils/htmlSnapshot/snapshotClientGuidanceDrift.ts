export const SNAPSHOT_CLIENT_GUIDANCE_DRIFT_JS = `
    function renderDriftSvg(container, drift) {
      clear(container);
      var activeVals = [];
      drift.points.forEach(function (pt) {
        ORDERED_DRIFT_METRICS.forEach(function (m) {
          if (!state.driftVisible.has(m)) return;
          var v = pt[m];
          if (typeof v === 'number' && isFinite(v)) activeVals.push(v);
        });
      });
      var maxAbs = activeVals.reduce(function (acc, v) { return Math.max(acc, Math.abs(v)); }, 0);
      var yBound = Math.max(10, Math.ceil((maxAbs * 1.2) / 10) * 10);
      var yTicks = [-yBound, -yBound / 2, 0, yBound / 2, yBound];

      var svgW = Math.max(320, container.clientWidth || 1050);
      var svgH = 220;
      var padL = 52;
      var padR = 32;
      var padT = 14;
      var padB = 28;
      var plotW = Math.max(120, svgW - padL - padR);
      var plotH = Math.max(90, svgH - padT - padB);
      var n = drift.points.length;

      var xFor = function (i) {
        if (n <= 1) return padL + plotW / 2;
        return padL + 16 + (i / (n - 1)) * (plotW - 32);
      };
      var yFor = function (v) {
        return padT + (1 - (v + yBound) / (2 * yBound)) * plotH;
      };

      var svg = svgEl('svg', { viewBox: '0 0 ' + svgW + ' ' + svgH, width: svgW, height: svgH, class: 'chart-svg' });

      yTicks.forEach(function (tv) {
        var ty = yFor(tv);
        svg.appendChild(svgEl('line', {
          x1: padL, y1: ty, x2: padL + plotW, y2: ty,
          stroke: tv === 0 ? '#64748B' : '#E2E8F0',
          'stroke-dasharray': tv === 0 ? '4 4' : '3 3',
          'stroke-width': tv === 0 ? 1.5 : 1,
        }));
        svg.appendChild(svgEl('text', {
          x: padL - 8, y: ty + 3.5, 'text-anchor': 'end',
          fill: '#64748B', 'font-size': 10.5, 'font-family': 'IBM Plex Mono, monospace',
        }, (tv > 0 ? '+' : '') + tv + '%'));
      });

      drift.points.forEach(function (pt, idx) {
        svg.appendChild(svgEl('text', {
          x: xFor(idx), y: svgH - 7, 'text-anchor': 'middle',
          fill: '#475569', 'font-size': 11, 'font-family': 'IBM Plex Mono, monospace',
        }, pt.shortLabel));
      });

      var activeMetrics = (drift && Array.isArray(drift.activeMetrics) && drift.activeMetrics.length > 0)
        ? drift.activeMetrics
        : ORDERED_DRIFT_METRICS;
      activeMetrics.forEach(function (m) {
        if (!state.driftVisible.has(m)) return;
        var summary = drift.summaries[m];
        if (!summary) return;
        var dParts = [];
        var pen = false;
        drift.points.forEach(function (pt, idx) {
          var v = pt[m];
          if (typeof v === 'number' && isFinite(v)) {
            dParts.push((pen ? 'L' : 'M') + xFor(idx).toFixed(1) + ',' + yFor(v).toFixed(1));
            pen = true;
          }
        });
        if (dParts.length > 0) {
          svg.appendChild(svgEl('path', {
            d: dParts.join(' '), fill: 'none', stroke: summary.color, 'stroke-width': 2.2,
          }));
        }
        drift.points.forEach(function (pt, idx) {
          var v = pt[m];
          if (typeof v !== 'number' || !isFinite(v)) return;
          var dot = svgEl('circle', {
            cx: xFor(idx), cy: yFor(v), r: 4.5,
            fill: '#FFFFFF', stroke: summary.color, 'stroke-width': 2,
            style: 'cursor:pointer;',
          });
          dot.addEventListener('mousemove', function (ev) {
            showTooltip(ev.clientX, ev.clientY, function (box) {
              var head = el('div', { className: 'tt-head' });
              head.appendChild(el('span', null, pt.quarterLabel));
              head.appendChild(el('span', { style: { fontSize: '11px', color: 'var(--text-muted)', fontWeight: '500' } }, 'Actual vs. Midpoint'));
              box.appendChild(head);
              activeMetrics.forEach(function (mm) {
                if (!state.driftVisible.has(mm)) return;
                var det = pt.details && pt.details[mm];
                if (!det) return;
                var sm = drift.summaries[mm];
                if (!sm) return;
                var lowerBetter = !!LOWER_BETTER_METRICS[mm];
                var favorable = lowerBetter ? det.driftPct < 0 : det.driftPct > 0;
                var unfavorable = lowerBetter ? det.driftPct > 0 : det.driftPct < 0;
                var row = el('div', { className: 'tt-row' });
                var l = el('span', { className: 'tt-left' });
                l.appendChild(el('span', { className: 'swatch', style: { backgroundColor: sm.color } }));
                l.appendChild(el('span', null, sm.shortLabel + (det.guidanceBasis === 'estimated' ? ' · Est.' : '')));
                var r = el('span', { className: 'tt-val ' + (favorable ? 'text-pos' : unfavorable ? 'text-neg' : '') }, fmtPct(det.driftPct, 1, true));
                row.appendChild(l); row.appendChild(r);
                box.appendChild(row);
                box.appendChild(el('div', { className: 'tt-sub' },
                  'Mid: ' + fmtGuidanceUnitVal(det.guidedMid, mm) + ' · Act: ' + fmtGuidanceUnitVal(det.actual, mm)));
              });
            });
          });
          dot.addEventListener('mouseleave', hideTooltip);
          svg.appendChild(dot);
        });
      });

      container.appendChild(svg);
    }
`;
