export const SNAPSHOT_CLIENT_MATRIX_JS = `
    // Section 2: Side-by-Side Peer Matrix & Radar
    function renderPeerMatrixAndRadar() {
      var wrap = document.getElementById('matrix-table-wrap');
      clear(wrap);
      var tbl = el('table', { className: 'data-table' });
      var thead = el('thead');
      var hr = el('tr');
      ['Company', 'Mkt Cap', 'CMP (₹)', 'P/E', 'TTM Sales', 'TTM OPM', 'TTM PAT', 'ROCE / ROE'].forEach(function (col) {
        hr.appendChild(el('th', null, col));
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      var tbody = el('tbody');
      DATA.peers.forEach(function (p) {
        var tr = el('tr', {
          className: 'clickable' + (state.focalTicker === p.ticker ? ' is-focal' : ''),
          onClick: function () {
            state.focalTicker = p.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });
        var tdName = el('td');
        var nameWrap = el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } });
        nameWrap.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color } }));
        nameWrap.appendChild(el('span', { className: 'mono', style: { fontWeight: '700', color: 'var(--text)' } }, p.ticker));
        nameWrap.appendChild(el('span', { style: { color: 'var(--text-muted)', fontSize: '12px', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis' } }, p.companyName));
        tdName.appendChild(nameWrap);
        tr.appendChild(tdName);
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(p.marketCapCr, 0)));
        tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '700', color: 'var(--text)' } }, fmtPrice(p.currentPrice, 1)));
        tr.appendChild(el('td', { className: 'mono' }, fmtMult(p.stockPE)));
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(p.ttmSales, 0)));
        tr.appendChild(el('td', { className: 'mono' }, fmtPct(p.ttmOpm, 1, false)));
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(p.ttmPat, 0)));
        var rr = (p.rocePct !== null ? Math.round(p.rocePct) + '%' : '—') + ' / ' + (p.roePct !== null ? Math.round(p.roePct) + '%' : '—');
        tr.appendChild(el('td', { className: 'mono' }, rr));
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);

      // Radar Legend
      var rLegend = document.getElementById('radar-legend');
      clear(rLegend);
      DATA.peers.forEach(function (p) {
        var isF = state.focalTicker === p.ticker;
        var btn = el('button', {
          type: 'button',
          className: 'toggle-btn' + (isF ? ' active-soft' : ''),
          style: { height: '26px', padding: '0 8px', fontSize: '11px' },
          onClick: function () {
            state.focalTicker = p.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });
        btn.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color, width: '8px', height: '8px' } }));
        btn.appendChild(el('span', { className: 'mono' }, p.ticker));
        rLegend.appendChild(btn);
      });

      // Radar SVG (4-axis normalized 0-100)
      var rWrap = document.getElementById('radar-svg-wrap');
      clear(rWrap);
      var axes = (DATA.radar && DATA.radar.axes) || [];
      if (axes.length === 4 && DATA.radar.hasAnyMetricData) {
        var svgW = 340;
        var svgH = 270;
        var cx = svgW / 2;
        var cy = svgH / 2;
        var maxR = 84;
        var angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI]; // Top, Right, Bottom, Left
        var svg = svgEl('svg', { viewBox: '0 0 ' + svgW + ' ' + svgH, width: svgW, height: svgH, class: 'chart-svg', style: 'max-width:340px;' });

        // Rings (25, 50, 75, 100)
        [25, 50, 75, 100].forEach(function (pct) {
          var r = (pct / 100) * maxR;
          var pts = angles.map(function (a) { return (cx + Math.cos(a) * r).toFixed(1) + ',' + (cy + Math.sin(a) * r).toFixed(1); }).join(' ');
          svg.appendChild(svgEl('polygon', { points: pts, fill: 'none', stroke: '#E2E8F0', 'stroke-width': 1 }));
          svg.appendChild(svgEl('text', {
            x: cx + r * 0.72 + 4, y: cy - r * 0.72 + 4,
            fill: '#94A3B8', 'font-size': 9, 'font-family': 'IBM Plex Mono, monospace',
          }, String(pct)));
        });

        // Axis spokes & labels
        axes.forEach(function (axis, idx) {
          var a = angles[idx];
          var x2 = cx + Math.cos(a) * maxR;
          var y2 = cy + Math.sin(a) * maxR;
          svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: x2, y2: y2, stroke: '#E2E8F0', 'stroke-width': 1 }));
          var lx = cx + Math.cos(a) * (maxR + 18);
          var ly = cy + Math.sin(a) * (maxR + 16);
          var anchor = idx === 1 ? 'start' : idx === 3 ? 'end' : 'middle';
          var dy = idx === 0 ? -2 : idx === 2 ? 9 : 4;
          var lbl = svgEl('text', {
            x: lx, y: ly + dy, 'text-anchor': anchor,
            fill: '#334155', 'font-size': 11, 'font-weight': '600',
            style: 'cursor:pointer;',
          }, axis.shortLabel);
          lbl.addEventListener('mousemove', function (ev) {
            showRadarAxisTooltip(axis, ev.clientX, ev.clientY);
          });
          lbl.addEventListener('mouseleave', hideTooltip);
          svg.appendChild(lbl);
        });

        // Peer polygons
        DATA.peers.forEach(function (p) {
          var isF = state.focalTicker === p.ticker;
          var pts = axes.map(function (axis, idx) {
            var scoreMap = axis.scoresByTicker || axis.scoreByTicker || {};
            var score = scoreMap[p.ticker];
            var r = (typeof score === 'number' && isFinite(score) ? score / 100 : 0) * maxR;
            return (cx + Math.cos(angles[idx]) * r).toFixed(1) + ',' + (cy + Math.sin(angles[idx]) * r).toFixed(1);
          }).join(' ');
          var poly = svgEl('polygon', {
            points: pts,
            fill: p.color,
            'fill-opacity': isF ? 0.22 : 0.07,
            stroke: p.color,
            'stroke-width': isF ? 2.4 : 1.5,
          });
          svg.appendChild(poly);
        });

        // Interactive hover hit targets on each axis vertex
        axes.forEach(function (axis, idx) {
          var a = angles[idx];
          var hit = svgEl('circle', {
            cx: cx + Math.cos(a) * (maxR * 0.6),
            cy: cy + Math.sin(a) * (maxR * 0.6),
            r: 28, fill: 'transparent', style: 'cursor:pointer;',
          });
          hit.addEventListener('mousemove', function (ev) { showRadarAxisTooltip(axis, ev.clientX, ev.clientY); });
          hit.addEventListener('mouseleave', hideTooltip);
          svg.appendChild(hit);
        });

        rWrap.appendChild(svg);
      } else {
        rWrap.appendChild(el('div', { className: 'chart-empty' }, 'Insufficient metrics to plot peer radar.'));
      }

      // 4-Axis Leader Footer
      var leaders = document.getElementById('radar-leaders');
      clear(leaders);
      axes.forEach(function (axis) {
        var isGrowth = axis.axisKey === 'revenue_growth' || axis.axisKey === 'eps_growth';
        var bestT = null;
        var bestV = null;
        DATA.peers.forEach(function (p) {
          var v = axis.rawByTicker[p.ticker];
          if (typeof v === 'number' && isFinite(v) && (bestV === null || v > bestV)) {
            bestV = v; bestT = p.ticker;
          }
        });
        var row = el('div', { className: 'radar-leader-row' });
        row.appendChild(el('span', { style: { color: 'var(--text-muted)' } }, axis.shortLabel));
        var valWrap = el('span', { className: 'mono', style: { color: 'var(--text)' } });
        if (bestT !== null && bestV !== null) {
          valWrap.appendChild(el('span', { style: { color: 'var(--text-muted)', marginRight: '5px' } }, bestT));
          valWrap.appendChild(el('strong', null, fmtPct(bestV, 1, isGrowth)));
        } else {
          valWrap.textContent = '—';
        }
        row.appendChild(valWrap);
        leaders.appendChild(row);
      });

      renderRadarMatrixSnapshotSummary();
    }

    function renderRadarMatrixSnapshotSummary() {
      var rmWrap = document.getElementById('radar-matrix-table-wrap');
      if (!rmWrap) return;
      clear(rmWrap);
      var rm = DATA.radarMatrix;
      var rmNote = document.getElementById('radar-matrix-weights-note');
      if (rmNote && rm && rm.normalizedWeightShares) {
        var ws = rm.normalizedWeightShares;
        var isEqual = ws.valuation === 25 && ws.capital_return === 25 && ws.margin_trend === 25 && ws.guidance === 25;
        rmNote.textContent = isEqual
          ? 'Equal 25% weights across Valuation · Return on Capital · Margin Trends · Guidance Reliability'
          : 'Composite weights: Val ' + ws.valuation + '% · RoCE ' + ws.capital_return + '% · Margin ' + ws.margin_trend + '% · Guid ' + ws.guidance + '%';
      }
      if (!rm || !Array.isArray(rm.rows) || rm.rows.length === 0) {
        rmWrap.appendChild(el('div', { className: 'chart-empty' }, 'No multi-axis radar matrix summary available.'));
        return;
      }

      var rows = rm.rows.slice().sort(function (a, b) {
        if (a.compositeScore === null && b.compositeScore === null) return a.ticker.localeCompare(b.ticker);
        if (a.compositeScore === null) return 1;
        if (b.compositeScore === null) return -1;
        return b.compositeScore - a.compositeScore;
      });

      var tbl = el('table', { className: 'data-table' });
      var thead = el('thead');
      var hr = el('tr');
      ['Company', 'Composite', 'Valuation (P/E · EV/EB)', 'Return on Cap (RoCE / ROE)', 'Margin Trends (OPM · Δ YoY)', 'Guidance Reliability'].forEach(function (col) {
        hr.appendChild(el('th', null, col));
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      var tbody = el('tbody');
      rows.forEach(function (r) {
        var peerMeta = peerByTicker[r.ticker] || {};
        var isF = state.focalTicker === r.ticker;
        var tr = el('tr', {
          className: 'clickable' + (isF ? ' is-focal' : ''),
          onClick: function () {
            state.focalTicker = r.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });

        var tdName = el('td');
        var nw = el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } });
        nw.appendChild(el('span', { className: 'swatch', style: { backgroundColor: peerMeta.color || '#2563EB' } }));
        nw.appendChild(el('span', { className: 'mono', style: { fontWeight: '700', color: 'var(--text)' } }, r.ticker));
        tdName.appendChild(nw);
        tr.appendChild(tdName);

        tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '700', color: 'var(--text)' } },
          (r.compositeScore !== null ? Math.round(r.compositeScore) + '/100' : '—') + ' (' + r.ratedPillarCount + '/4)'));
        tr.appendChild(el('td', { className: 'mono' },
          (r.valuationScore !== null ? Math.round(r.valuationScore) : '—') + ' · ' + fmtMult(r.stockPE) + ' / ' + fmtMult(r.trailingEvEbitda)));
        tr.appendChild(el('td', { className: 'mono' },
          (r.capitalReturnScore !== null ? Math.round(r.capitalReturnScore) : '—') + ' · ' + fmtPct(r.rocePct, 1, false) + ' / ' + fmtPct(r.roePct, 1, false)));

        var ppTxt = r.opmDeltaYoYPp !== null ? ((r.opmDeltaYoYPp > 0 ? '+' : '') + Number(r.opmDeltaYoYPp).toFixed(1) + 'pp') : '—';
        tr.appendChild(el('td', { className: 'mono' },
          (r.marginTrendScore !== null ? Math.round(r.marginTrendScore) : '—') + ' · ' + fmtPct(r.ttmOpmPct, 1, false) + ' (' + ppTxt + ')'));

        var guidTxt = r.evaluatedCount > 0
          ? Math.round(r.hitRatePct) + '% (' + (r.beatCount + r.inRangeCount) + '/' + r.evaluatedCount + ' · ' + r.managementStyle + ')'
          : 'Unrated';
        tr.appendChild(el('td', { className: 'mono' }, guidTxt));
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      rmWrap.appendChild(tbl);
    }

    function showRadarAxisTooltip(axis, clientX, clientY) {
      var isGrowth = axis.axisKey === 'revenue_growth' || axis.axisKey === 'eps_growth';
      showTooltip(clientX, clientY, function (box) {
        var head = el('div', { className: 'tt-head' });
        head.appendChild(el('span', null, axis.axisLabel || axis.shortLabel));
        head.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)' } }, '0–100'));
        box.appendChild(head);
        DATA.peers.forEach(function (p) {
          var raw = axis.rawByTicker[p.ticker];
          var scoreMap = axis.scoresByTicker || axis.scoreByTicker || {};
          var score = scoreMap[p.ticker];
          var row = el('div', { className: 'tt-row' });
          var left = el('span', { className: 'tt-left' });
          left.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color } }));
          left.appendChild(el('span', { className: 'mono' }, p.ticker));
          var right = el('span', { className: 'tt-val' },
            (typeof raw === 'number' ? fmtPct(raw, 1, isGrowth) : '—') +
            ' (' + (typeof score === 'number' ? Math.round(score) + '/100' : '—') + ')');
          row.appendChild(left);
          row.appendChild(right);
          box.appendChild(row);
        });
      });
    }
`;
