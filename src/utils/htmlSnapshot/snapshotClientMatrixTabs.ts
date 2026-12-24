export const SNAPSHOT_CLIENT_MATRIX_TABS_JS = `
    function renderSnapThesisPanel() {
      var panel = document.getElementById('snap-thesis-panel');
      if (!panel) return;
      clear(panel);
      var items = (DATA.matrixExtended && DATA.matrixExtended.thesis) || [];

      var bar = el('div', { className: 'matrix-sub-bar' });
      bar.appendChild(el('h3', { style: { margin: '0', fontSize: '14px', fontWeight: '700' } }, 'Research Thesis & Conviction Memos'));
      bar.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)' } }, 'Read-only investment thesis, price zones, catalysts & risks'));
      panel.appendChild(bar);

      if (items.length === 0) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'No thesis notes captured in this snapshot.'));
        return;
      }

      var grid = el('div', { className: 'thesis-grid' });
      items.forEach(function (item) {
        var isF = state.focalTicker === item.ticker;
        var card = el('div', { className: 'thesis-card' + (isF ? ' is-focal' : '') });
        var head = el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } });
        var titleBtn = el('button', {
          type: 'button',
          className: 'toggle-btn',
          style: { height: '28px', padding: '0 8px' },
          onClick: function () { state.focalTicker = item.ticker; focusPeerFromMatrix(); },
        });
        titleBtn.appendChild(el('span', { className: 'swatch', style: { backgroundColor: item.color } }));
        titleBtn.appendChild(el('span', { className: 'mono', style: { fontWeight: '700' } }, item.ticker));
        head.appendChild(titleBtn);

        var badges = el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } });
        badges.appendChild(el('span', { className: 'badge-chip' }, item.conviction + ' · ' + item.stance));
        if (item.targetBuyPrice !== null) {
          badges.appendChild(el('span', { className: 'badge-chip' }, 'Buy ' + fmtPrice(item.targetBuyPrice, 0)));
        }
        if (item.targetExitPrice !== null) {
          badges.appendChild(el('span', { className: 'badge-chip badge-ideal' }, 'Exit ' + fmtPrice(item.targetExitPrice, 0)));
        }
        head.appendChild(badges);
        card.appendChild(head);

        var hasText = (item.thesis && item.thesis.trim()) || (item.catalysts && item.catalysts.trim()) || (item.risks && item.risks.trim());
        if (!hasText) {
          card.appendChild(el('div', { style: { fontSize: '12px', color: 'var(--text-muted)' } }, 'No memo body recorded for ' + item.companyName + '.'));
        } else {
          [['Thesis', item.thesis], ['Catalysts', item.catalysts], ['Key Risks', item.risks]].forEach(function (pair) {
            if (pair[1] && pair[1].trim()) {
              var blk = el('div');
              blk.appendChild(el('div', { className: 'thesis-block-title' }, pair[0]));
              blk.appendChild(el('div', { className: 'thesis-block-text' }, pair[1]));
              card.appendChild(blk);
            }
          });
        }
        grid.appendChild(card);
      });
      panel.appendChild(grid);
    }

    function corrCellClass(r, diag) {
      if (diag) return 'corr-cell corr-diag';
      if (r === null || r === undefined || !isFinite(r)) return 'corr-cell corr-missing';
      if (r >= 0.7) return 'corr-cell corr-strong-pos';
      if (r >= 0.35) return 'corr-cell corr-mod-pos';
      if (r >= 0.15) return 'corr-cell corr-mild-pos';
      if (r > -0.15) return 'corr-cell corr-neutral';
      if (r > -0.35) return 'corr-cell corr-mild-neg';
      if (r > -0.7) return 'corr-cell corr-mod-neg';
      return 'corr-cell corr-strong-neg';
    }

    function renderSnapCorrelationPanel() {
      var panel = document.getElementById('snap-correlation-panel');
      if (!panel) return;
      clear(panel);
      var corrRoot = DATA.matrixExtended && DATA.matrixExtended.correlation;
      if (!corrRoot || !corrRoot.windows) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'No correlation matrix data available.'));
        return;
      }

      var bar = el('div', { className: 'matrix-sub-bar' });
      var titleBox = el('div');
      titleBox.appendChild(el('h3', { style: { margin: '0', fontSize: '14px', fontWeight: '700' } }, 'Weekly Return Correlation Matrix'));
      var winData = corrRoot.windows[state.corrWindow] || corrRoot.windows['1Y'];
      titleBox.appendChild(el('div', { style: { fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' } },
        winData && winData.hasAnyCorrelation
          ? 'Basket Avg r: ' + (winData.avgCorrelation !== null ? Number(winData.avgCorrelation).toFixed(2) : '—') + ' · ' + winData.validPairCount + '/' + winData.totalPairCount + ' pairs'
          : 'Weekly return Pearson correlation'));
      bar.appendChild(titleBox);

      var controls = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } });
      var wSeg = el('div', { className: 'seg-group' });
      ['1Y', '3Y', '5Y', 'ALL'].forEach(function (wk) {
        wSeg.appendChild(el('button', {
          type: 'button',
          className: 'seg-btn' + (state.corrWindow === wk ? ' active' : ''),
          onClick: function () { state.corrWindow = wk; renderSnapCorrelationPanel(); },
        }, wk === 'ALL' ? 'All' : wk));
      });
      var oSeg = el('div', { className: 'seg-group' });
      (corrRoot.orderModes || []).forEach(function (om) {
        oSeg.appendChild(el('button', {
          type: 'button',
          className: 'seg-btn' + (state.corrOrder === om.key ? ' active' : ''),
          onClick: function () { state.corrOrder = om.key; renderSnapCorrelationPanel(); },
        }, om.label));
      });
      controls.appendChild(wSeg);
      controls.appendChild(oSeg);
      bar.appendChild(controls);
      panel.appendChild(bar);

      if (!winData || !winData.hasAnyCorrelation) {
        panel.appendChild(el('div', { className: 'chart-empty' }, 'Insufficient overlapping weekly price history for this window.'));
        return;
      }

      var order = state.corrOrder === 'clustered'
        ? winData.clusteredOrder
        : state.corrOrder === 'avg_corr'
          ? winData.avgOrder
          : winData.tickers;

      var tWrap = el('div', { className: 'table-scroll' });
      var tbl = el('table', { className: 'data-table' });
      var thead = el('thead');
      var hr = el('tr');
      hr.appendChild(el('th', { className: 'sticky-col' }, 'Peer'));
      order.forEach(function (t) {
        hr.appendChild(el('th', { className: 'mono', style: { textAlign: 'center' } }, t));
      });
      thead.appendChild(hr);
      tbl.appendChild(thead);

      var tbody = el('tbody');
      order.forEach(function (rowT) {
        var tr = el('tr', { className: state.focalTicker === rowT ? 'is-focal' : '' });
        tr.appendChild(el('td', { className: 'sticky-col mono', style: { fontWeight: '700' } }, rowT));
        order.forEach(function (colT) {
          var cell = (winData.cellsByTicker[rowT] && winData.cellsByTicker[rowT][colT]) || { r: null, w: 0, diag: rowT === colT };
          var txt = cell.diag ? '1.00' : (cell.r !== null ? (cell.r > 0 ? '+' : '') + Number(cell.r).toFixed(2) : '—');
          tr.appendChild(el('td', { className: corrCellClass(cell.r, cell.diag), title: rowT + ' vs ' + colT + ' (' + cell.w + ' wks)' }, txt));
        });
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      tWrap.appendChild(tbl);
      panel.appendChild(tWrap);
    }
`;
