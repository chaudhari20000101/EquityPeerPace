export const SNAPSHOT_CLIENT_MATRIX_TABLES_JS = `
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
        var tr = el('tr', {
          className: 'clickable' + (state.focalTicker === r.ticker ? ' is-focal' : ''),
          onClick: function () { state.focalTicker = r.ticker; focusPeerFromMatrix(); },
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

    function renderSnapScenariosPanel() {
      var panel = document.getElementById('snap-scenarios-panel');
      if (!panel) return;
      clear(panel);
      var sc = DATA.matrixExtended && DATA.matrixExtended.scenarios;
      if (!sc) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'No Bull / Base / Bear scenario models captured.'));
        return;
      }

      var bar = el('div', { className: 'matrix-sub-bar' });
      var titleBox = el('div');
      titleBox.appendChild(el('h3', { style: { margin: '0', fontSize: '14px', fontWeight: '700' } }, 'Bull / Base / Bear Valuation Scenarios'));
      titleBox.appendChild(el('div', { style: { fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' } }, 'Read-only scenario targets anchored to management guidance or historical CAGR'));
      bar.appendChild(titleBox);

      var seg = el('div', { className: 'seg-group' });
      [['pe', 'P/E Multiple'], ['ev_ebitda', 'EV / EBITDA']].forEach(function (pair) {
        seg.appendChild(el('button', {
          type: 'button',
          className: 'seg-btn' + (state.scenarioMode === pair[0] ? ' active' : ''),
          onClick: function () { state.scenarioMode = pair[0]; renderSnapScenariosPanel(); },
        }, pair[1]));
      });
      bar.appendChild(seg);
      panel.appendChild(bar);

      var rows = state.scenarioMode === 'ev_ebitda' ? (sc.evEbitda || []) : (sc.pe || []);
      if (rows.length === 0) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'No scenario rows available for this multiple basis.'));
        return;
      }

      var tWrap = el('div', { className: 'table-scroll' });
      var tbl = el('table', { className: 'data-table' });
      var thead = el('thead');
      var hr = el('tr');
      ['Peer', 'Horizon', 'CMP', 'Curr Mult', 'Bear Target', 'Base Target', 'Bull Target', 'R:R'].forEach(function (c) {
        hr.appendChild(el('th', null, c));
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      var tbody = el('tbody');
      rows.forEach(function (r) {
        var peerMeta = peerByTicker[r.ticker] || {};
        var tr = el('tr', {
          className: 'clickable' + (state.focalTicker === r.ticker ? ' is-focal' : ''),
          onClick: function () { state.focalTicker = r.ticker; focusPeerFromMatrix(); },
        });
        var tdN = el('td');
        var nw = el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } });
        nw.appendChild(el('span', { className: 'swatch', style: { backgroundColor: peerMeta.color || '#2563EB' } }));
        nw.appendChild(el('span', { className: 'mono', style: { fontWeight: '700', color: 'var(--text)' } }, r.ticker));
        tdN.appendChild(nw);
        tr.appendChild(tdN);
        tr.appendChild(el('td', { className: 'mono' }, r.horizonLabel + ' · ' + r.source));
        tr.appendChild(el('td', { className: 'mono' }, fmtPrice(r.cmp, 1)));
        tr.appendChild(el('td', { className: 'mono' }, fmtMult(r.currentMultiple)));
        [r.bear, r.base, r.bull].forEach(function (cs, idx) {
          var cls = cs.upsidePct >= 0 ? 'text-pos' : 'text-neg';
          var cell = el('td', { className: 'mono' });
          cell.appendChild(el('span', { style: { fontWeight: idx === 1 ? '700' : '600', color: 'var(--text)' } }, fmtPrice(cs.impliedPrice, 0)));
          cell.appendChild(el('span', { className: cls, style: { marginLeft: '6px', fontSize: '11px' } }, '(' + fmtPct(cs.upsidePct, 1, true) + ')'));
          tr.appendChild(cell);
        });
        tr.appendChild(el('td', { className: 'mono' }, r.riskRewardRatio !== null ? Number(r.riskRewardRatio).toFixed(2) + 'x' : '—'));
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      tWrap.appendChild(tbl);
      panel.appendChild(tWrap);
    }

    function renderSnapCashWcPanel() {
      var panel = document.getElementById('snap-cash-wc-panel');
      if (!panel) return;
      clear(panel);
      var rows = (DATA.matrixExtended && DATA.matrixExtended.cashWc) || [];
      var bar = el('div', { className: 'matrix-sub-bar' });
      bar.appendChild(el('h3', { style: { margin: '0', fontSize: '14px', fontWeight: '700' } }, 'Cash Conversion & Working Capital'));
      bar.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)' } }, 'Latest annual CFO, Capex, FCF & Working Capital days'));
      panel.appendChild(bar);

      if (rows.length === 0) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'No cash conversion data available.'));
        return;
      }

      var tWrap = el('div', { className: 'table-scroll' });
      var tbl = el('table', { className: 'data-table' });
      var thead = el('thead');
      var hr = el('tr');
      ['Peer', 'FY', 'CFO', 'Capex', 'FCF', 'CFO/PAT', '3Y Avg CFO/PAT', 'CCC (d)', 'WC Days'].forEach(function (c) {
        hr.appendChild(el('th', null, c));
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      var tbody = el('tbody');
      rows.forEach(function (s) {
        var peerMeta = peerByTicker[s.ticker] || {};
        var tr = el('tr', {
          className: 'clickable' + (state.focalTicker === s.ticker ? ' is-focal' : ''),
          onClick: function () { state.focalTicker = s.ticker; focusPeerFromMatrix(); },
        });
        var tdN = el('td');
        var nw = el('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } });
        nw.appendChild(el('span', { className: 'swatch', style: { backgroundColor: peerMeta.color || '#2563EB' } }));
        nw.appendChild(el('span', { className: 'mono', style: { fontWeight: '700', color: 'var(--text)' } }, s.ticker));
        tdN.appendChild(nw);
        tr.appendChild(tdN);
        tr.appendChild(el('td', { className: 'mono' }, s.latestPeriodLabel || '—'));
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(s.cfoCr, 0)));
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(s.capexCr, 0)));
        tr.appendChild(el('td', { className: 'mono' }, fmtCr(s.fcfCr, 0)));
        tr.appendChild(el('td', { className: 'mono' }, fmtPct(s.cfoToPatPct, 0, false)));
        tr.appendChild(el('td', { className: 'mono' }, fmtPct(s.avg3yCfoToPatPct, 0, false)));
        tr.appendChild(el('td', { className: 'mono' }, s.cashConversionCycle !== null ? Math.round(s.cashConversionCycle) + 'd' : '—'));
        tr.appendChild(el('td', { className: 'mono' }, s.workingCapitalDays !== null ? Math.round(s.workingCapitalDays) + 'd' : '—'));
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      tWrap.appendChild(tbl);
      panel.appendChild(tWrap);
    }
`;
