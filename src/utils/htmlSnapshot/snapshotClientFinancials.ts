export const SNAPSHOT_CLIENT_FINANCIALS_JS = `
    // Section 4: Screener-Style Financial Statements (Read-Only)
    function renderFinancials() {
      var peerTabs = document.getElementById('fin-peer-tabs');
      clear(peerTabs);
      DATA.peers.forEach(function (p) {
        var btn = el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(state.focalTicker === p.ticker),
          className: 'seg-btn' + (state.focalTicker === p.ticker ? ' active' : ''),
          onClick: function () {
            state.focalTicker = p.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });
        btn.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color, width: '8px', height: '8px', marginRight: '6px' } }));
        btn.appendChild(el('span', { className: 'mono' }, p.ticker));
        peerTabs.appendChild(btn);
      });

      var card = document.getElementById('fin-card');
      clear(card);
      var active = DATA.financialsByTicker[state.focalTicker] || DATA.financialsByTicker[DATA.peers[0].ticker];
      if (!active) return;

      // Company Header + Top Ratios
      var head = el('div', { className: 'card-header' });
      var left = el('div');
      left.appendChild(el('strong', { style: { fontSize: '15px' } }, active.companyName));
      left.appendChild(el('span', { style: { fontSize: '12px', color: 'var(--text-muted)', marginLeft: '8px' } }, '· ' + active.sourceType));
      head.appendChild(left);
      var cleanScreener = safeUrl(active.screenerUrl);
      if (cleanScreener) {
        head.appendChild(el('a', { href: cleanScreener, target: '_blank', rel: 'noopener noreferrer', className: 'ext-link', style: { fontSize: '12px' } }, 'View source on Screener.in ↗'));
      }
      card.appendChild(head);

      var rStrip = el('div', { className: 'ratios-strip' });
      var r = active.topRatios || {};
      [
        ['Market Cap', fmtCr(r.marketCapCr, 0)],
        ['Current Price', fmtPrice(r.currentPrice, 1)],
        ['Stock P/E', fmtMult(r.stockPE)],
        ['Book Value', fmtPrice(r.bookValue, 0)],
        ['ROCE', fmtPct(r.rocePct, 1, false)],
        ['ROE', fmtPct(r.roePct, 1, false)],
      ].forEach(function (pair) {
        var item = el('div');
        item.appendChild(el('div', { className: 'ratio-item-label' }, pair[0]));
        item.appendChild(el('div', { className: 'ratio-item-val' }, pair[1]));
        rStrip.appendChild(item);
      });
      card.appendChild(rStrip);

      // Statement Section Tabs
      var secTabs = el('div', { className: 'tab-bar' });
      var sections = [
        { key: 'quarters', label: 'Quarterly Results' },
        { key: 'profitLoss', label: 'Profit & Loss' },
        { key: 'balanceSheet', label: 'Balance Sheet' },
        { key: 'cashFlow', label: 'Cash Flows' },
        { key: 'ratios', label: 'Ratios' },
        { key: 'shareholdingQuarterly', label: 'Shareholding' },
      ];
      sections.forEach(function (sec) {
        secTabs.appendChild(el('button', {
          type: 'button',
          className: 'tab-btn' + (state.finSection === sec.key ? ' active' : ''),
          'data-testid': 'snap-fin-tab-' + sec.key,
          onClick: function () { state.finSection = sec.key; renderFinancials(); },
        }, sec.label));
      });
      card.appendChild(secTabs);

      var tableData = active[state.finSection];
      var scrollWrap = el('div', { className: 'table-scroll' });
      if (!tableData || !tableData.rows || tableData.rows.length === 0) {
        scrollWrap.appendChild(el('div', { className: 'chart-empty' }, 'No rows available for this statement section.'));
      } else {
        var projCols = state.finSection === 'profitLoss' ? (active.projectedColumns || []) : [];
        var tbl = el('table', { className: 'data-table' });
        var thead = el('thead');
        var hr = el('tr');
        hr.appendChild(el('th', { className: 'sticky-col' }, 'Line Item'));
        tableData.columns.forEach(function (col) { hr.appendChild(el('th', { className: 'mono' }, col)); });
        projCols.forEach(function (pc) {
          hr.appendChild(el('th', { className: 'mono', style: { color: 'var(--accent-dark)', background: '#EFF6FF' } }, pc.horizonLabel + ' (Guided)'));
        });
        thead.appendChild(hr);
        tbl.appendChild(thead);

        var tbody = el('tbody');
        tableData.rows.forEach(function (row) {
          var tr = el('tr');
          tr.appendChild(el('td', {
            className: 'sticky-col',
            style: { fontWeight: row.isStrong ? '700' : '400', color: row.isStrong ? 'var(--text)' : 'var(--text-secondary)' },
          }, row.label));
          tableData.columns.forEach(function (_col, cIdx) {
            var rawText = (row.rawValues && row.rawValues[cIdx]) || '';
            var val = row.values && row.values[cIdx];
            var display = rawText || (typeof val === 'number' ? (row.isPercent ? fmtPct(val, 1, false) : fmtInrNum(val, 0)) : '—');
            tr.appendChild(el('td', { className: 'mono', style: { fontWeight: row.isStrong ? '600' : '400' } }, display));
          });
          projCols.forEach(function (pc) {
            var lower = (row.label || '').toLowerCase();
            var rng = null;
            var isPct = false;
            var isEps = false;
            if (lower.indexOf('sales') >= 0 || lower.indexOf('revenue') >= 0) rng = pc.sales;
            else if (lower.indexOf('operating profit') >= 0 || lower.indexOf('financing profit') >= 0) rng = pc.operatingProfit;
            else if (lower.indexOf('opm') >= 0 || lower.indexOf('financing margin') >= 0) { rng = pc.opmPct; isPct = true; }
            else if (lower.indexOf('net profit') >= 0) rng = pc.netProfit;
            else if (lower.indexOf('eps') >= 0) { rng = pc.eps; isEps = true; }
            var txt = '—';
            if (rng && rng.mid !== null) {
              var fmtOne = function (x) { return isPct ? fmtPct(x, 1, false) : isEps ? fmtPrice(x, 1) : fmtInrNum(Math.round(x), 0); };
              txt = rng.low !== null && rng.high !== null && rng.low !== rng.high
                ? fmtOne(rng.low) + '–' + fmtOne(rng.high)
                : fmtOne(rng.mid);
            }
            tr.appendChild(el('td', { className: 'mono', style: { color: 'var(--accent-dark)', background: '#F8FBFF', fontWeight: '600' } }, txt));
          });
          tbody.appendChild(tr);
        });
        tbl.appendChild(tbody);
        scrollWrap.appendChild(tbl);
      }
      card.appendChild(scrollWrap);
    }

    // Read-Only Revision Trail Drawer
    var drawerBackdrop = document.getElementById('trail-drawer');
    function closeTrailDrawer() {
      state.drawerEntry = null;
      drawerBackdrop.classList.remove('open');
    }
    function openTrailDrawer(ticker, entryId) {
      var pg = DATA.guidanceByTicker[ticker];
      if (!pg) return;
      var entry = (pg.entries || []).find(function (e) { return e.id === entryId; });
      if (!entry) return;
      state.drawerEntry = { ticker: ticker, entry: entry };

      document.getElementById('drawer-title').textContent =
        ticker + ' · ' + entry.periodLabel + ' (' + fmtGuidanceMetricLabel(entry.metric) + ')' +
        (entry.guidanceBasis === 'estimated' ? ' · Estimated' : ' · Direct');
      document.getElementById('drawer-sub').textContent =
        'Read-Only Revision Trail · Current Range: ' +
        fmtGuidanceUnitVal(entry.currentRange.low, entry.metric, entry.valueType) + ' – ' +
        fmtGuidanceUnitVal(entry.currentRange.high, entry.metric, entry.valueType) +
        ' (Mid: ' + fmtGuidanceUnitVal(entry.currentRange.mid, entry.metric, entry.valueType) + ')';

      var body = document.getElementById('drawer-body');
      clear(body);

      if (entry.derivationBasis) {
        var basisBox = el('div', { className: 'rev-item', style: { background: '#FFFBEB', borderColor: '#FDE68A' } });
        basisBox.appendChild(el('div', { style: { fontWeight: '700', marginBottom: '4px', color: '#92400E' } }, 'Derivation Basis (Estimated)'));
        basisBox.appendChild(el('div', { style: { fontSize: '12px', color: '#78350F' } }, entry.derivationBasis));
        body.appendChild(basisBox);
      }

      if (entry.evaluatedActual !== null) {
        var summaryBox = el('div', { className: 'rev-item', style: { background: '#FFFFFF' } });
        summaryBox.appendChild(el('div', { style: { fontWeight: '700', marginBottom: '4px' } }, 'Promise vs. Delivery'));
        summaryBox.appendChild(el('div', { className: 'mono' },
          'Actual: ' + fmtGuidanceUnitVal(entry.evaluatedActual, entry.metric) +
          ' · Verdict: ' + entry.evaluatedVerdict.replace('_', '-').toUpperCase() +
          (entry.evaluatedVariancePct !== null ? ' (' + fmtPct(entry.evaluatedVariancePct, 1, true) + ' vs Mid)' : '')));
        body.appendChild(summaryBox);
      }

      body.appendChild(el('div', { style: { fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)' } },
        'Chronological Revisions (' + (entry.revisions || []).length + ')'));

      (entry.revisions || []).forEach(function (rev) {
        var card = el('div', { className: 'rev-item' });
        var rTop = el('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '8px', fontWeight: '700' } });
        rTop.appendChild(el('span', { className: 'mono' }, rev.asOfQuarter + ' · ' + rev.reportedDate + (rev.guidanceBasis === 'estimated' ? ' · Est.' : '')));
        rTop.appendChild(el('span', { className: 'mono', style: { color: 'var(--accent-dark)' } }, rev.direction));
        card.appendChild(rTop);
        card.appendChild(el('div', { className: 'mono', style: { marginTop: '4px', fontWeight: '600' } },
          'Low ' + fmtGuidanceUnitVal(rev.low, entry.metric, entry.valueType) +
          ' · Mid ' + fmtGuidanceUnitVal(rev.mid, entry.metric, entry.valueType) +
          ' · High ' + fmtGuidanceUnitVal(rev.high, entry.metric, entry.valueType)));
        if (rev.derivationBasis) {
          card.appendChild(el('div', { style: { marginTop: '4px', fontSize: '11.5px', color: '#B45309' } }, 'Basis: ' + rev.derivationBasis));
        }
        if (rev.quote) {
          card.appendChild(el('div', { style: { marginTop: '6px', color: 'var(--text-secondary)', fontStyle: 'italic' } }, '"' + rev.quote + '"'));
        }
        var srcRow = el('div', { style: { marginTop: '6px', fontSize: '11.5px', color: 'var(--text-muted)' } });
        var srcTypeLabel = fmtGuidanceSourceLabel(rev.sourceType);
        srcRow.appendChild(el('span', null, fmtSpeakerText(rev) + ' · ' + (srcTypeLabel ? srcTypeLabel + ' · ' : '') + (rev.sourceTitle || '')));
        var cleanU = safeUrl(rev.sourceUrl);
        if (cleanU) {
          srcRow.appendChild(el('span', null, ' · '));
          srcRow.appendChild(el('a', { href: cleanU, target: '_blank', rel: 'noopener noreferrer', className: 'ext-link' }, 'Source ↗'));
        }
        card.appendChild(srcRow);
        body.appendChild(card);
      });

      drawerBackdrop.classList.add('open');
    }

    document.getElementById('drawer-close-btn').addEventListener('click', closeTrailDrawer);
    drawerBackdrop.addEventListener('click', function (ev) {
      if (ev.target === drawerBackdrop) closeTrailDrawer();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && state.drawerEntry) closeTrailDrawer();
    });

    // Initial render & responsive redraw on resize
    renderControls();
    renderAllPanes();
    renderPeerMatrixAndRadar();
    renderGuidanceSection();
    renderFinancials();

    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        renderAllPanes();
        renderGuidanceSection();
      }, 120);
    });
  })();
`;
