export const SNAPSHOT_CLIENT_CONTROLS_JS = `
    function renderControls() {
      var visPeers = getVisiblePeers();
      var isSingle = visPeers.length === 1;
      var effFair = !isSingle && state.fairComparison;
      var useMultiY = !isSingle && !effFair && state.multiYAxis;

      document.getElementById('charts-subtitle').textContent =
        'Weekly aligned timeline · ' +
        (isSingle
          ? (state.soloTicker ? 'Solo view (' + state.soloTicker + ') · actual values' : 'Single-stock view · actual values')
          : effFair
            ? 'Indexed to 0% at zoomed window start'
            : useMultiY
              ? 'Independent Y-axis per peer (auto-fit to pane height)'
              : 'Absolute values (shared Y-axis)') +
        ' · ' +
        (DATA.meta.reportingLagDays > 0
          ? 'Quarterly results offset +' + DATA.meta.reportingLagDays + 'd announcement lag'
          : 'Quarterly results aligned to quarter-end');

      var tfGroup = document.getElementById('tf-group');
      clear(tfGroup);
      ['1y', '3y', '5y', 'max'].forEach(function (tf) {
        var btn = el('button', {
          type: 'button',
          className: 'seg-btn' + (state.timeframe === tf ? ' active' : ''),
          'aria-pressed': String(state.timeframe === tf),
          'data-testid': 'snap-tf-' + tf,
          onClick: function () {
            state.timeframe = tf;
            var w = computeWindowForTimeframe(tf);
            state.zoomStart = w.start;
            state.zoomEnd = w.end;
            renderControls();
            renderAllPanes();
          },
        }, tf.toUpperCase());
        tfGroup.appendChild(btn);
      });

      var btnFair = document.getElementById('btn-fair');
      clear(btnFair);
      btnFair.disabled = isSingle;
      btnFair.className = 'toggle-btn' + (effFair ? ' active-blue' : '');
      btnFair.setAttribute('aria-pressed', String(effFair));
      btnFair.appendChild(el('span', null, 'Fair Comparison (0% Indexed)'));
      btnFair.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', opacity: '0.9' } }, isSingle ? 'AUTO' : effFair ? 'ON' : 'OFF'));
      btnFair.onclick = function () {
        if (isSingle) return;
        state.fairComparison = !state.fairComparison;
        if (state.fairComparison) state.multiYAxis = false;
        renderControls();
        renderAllPanes();
      };

      var btnMulti = document.getElementById('btn-multi-y');
      clear(btnMulti);
      btnMulti.disabled = isSingle;
      btnMulti.className = 'toggle-btn' + (useMultiY ? ' active-indigo' : '');
      btnMulti.setAttribute('aria-pressed', String(useMultiY));
      btnMulti.appendChild(el('span', null, 'Multi Y-Axis (Fit Peers)'));
      btnMulti.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', opacity: '0.9' } }, isSingle ? '1-AXIS' : useMultiY ? 'ON' : 'OFF'));
      btnMulti.onclick = function () {
        if (isSingle) return;
        if (state.fairComparison) {
          state.fairComparison = false;
          state.multiYAxis = true;
        } else {
          state.multiYAxis = !state.multiYAxis;
        }
        renderControls();
        renderAllPanes();
      };

      var btnGuid = document.getElementById('btn-guid-overlay');
      if (DATA.meta.hasAnyGuidance) {
        btnGuid.style.display = 'inline-flex';
        clear(btnGuid);
        btnGuid.className = 'toggle-btn' + (state.showGuidanceOverlay ? ' active-soft' : '');
        btnGuid.setAttribute('aria-pressed', String(state.showGuidanceOverlay));
        btnGuid.appendChild(el('span', null, 'Guidance Overlay: ' + (state.showGuidanceOverlay ? 'On' : 'Off')));
        btnGuid.onclick = function () {
          state.showGuidanceOverlay = !state.showGuidanceOverlay;
          renderControls();
          renderAllPanes();
        };
      } else {
        btnGuid.style.display = 'none';
      }

      var soloWrap = document.getElementById('solo-wrap');
      clear(soloWrap);
      if (DATA.peers.length > 1) {
        soloWrap.appendChild(el('label', { for: 'snap-solo-sel', style: { fontSize: '12px', color: 'var(--text-muted)' } }, 'Solo:'));
        var sel = el('select', {
          id: 'snap-solo-sel',
          className: 'clean-select',
          onChange: function (e) {
            state.soloTicker = e.target.value || null;
            if (state.soloTicker) state.focalTicker = state.soloTicker;
            renderControls();
            renderAllPanes();
          },
        });
        sel.appendChild(el('option', { value: '' }, 'All Peers'));
        DATA.peers.forEach(function (p) {
          var opt = el('option', { value: p.ticker }, p.ticker);
          if (state.soloTicker === p.ticker) opt.selected = true;
          sel.appendChild(opt);
        });
        soloWrap.appendChild(sel);
      }

      var legendRow = document.getElementById('peer-legend-row');
      clear(legendRow);
      legendRow.appendChild(el('span', { style: { fontSize: '12px', color: 'var(--text-muted)', fontWeight: '500' } }, state.soloTicker ? 'Solo Stock:' : 'Toggle Series:'));
      DATA.peers.forEach(function (p) {
        var isHidden = state.soloTicker ? p.ticker !== state.soloTicker : state.hiddenSet.has(p.ticker);
        var btn = el('button', {
          type: 'button',
          className: 'peer-legend-btn' + (isHidden ? ' is-hidden' : ''),
          'aria-pressed': String(!isHidden),
          onClick: function () {
            if (state.soloTicker) {
              state.soloTicker = state.soloTicker === p.ticker ? null : p.ticker;
            } else {
              if (state.hiddenSet.has(p.ticker)) {
                state.hiddenSet.delete(p.ticker);
              } else if (DATA.peers.length - state.hiddenSet.size > 1) {
                state.hiddenSet.add(p.ticker);
              }
            }
            renderControls();
            renderAllPanes();
          },
        });
        btn.appendChild(el('span', { className: 'swatch-line', style: { backgroundColor: p.color } }));
        btn.appendChild(el('span', null, p.ticker));
        legendRow.appendChild(btn);
      });

      var zoomBar = document.getElementById('zoom-bar');
      clear(zoomBar);
      var total = DATA.timeline.dates.length;
      if (total > 2) {
        var minGap = Math.min(8, total - 1);
        zoomBar.appendChild(el('span', { style: { fontWeight: '600', color: 'var(--text-secondary)' } }, 'Timeline Window:'));
        var rangeLabel = el('span', { className: 'mono', style: { color: 'var(--text)', fontWeight: '600' } },
          fmtFullDate(DATA.timeline.dates[state.zoomStart]) + ' → ' + fmtFullDate(DATA.timeline.dates[state.zoomEnd]));
        zoomBar.appendChild(rangeLabel);

        var sliders = el('div', { className: 'zoom-sliders' });
        var startInput = el('input', {
          type: 'range',
          min: 0,
          max: total - 1 - minGap,
          value: state.zoomStart,
          'aria-label': 'Zoom start week',
          onInput: function (e) {
            var v = parseInt(e.target.value, 10);
            if (v > state.zoomEnd - minGap) v = state.zoomEnd - minGap;
            state.zoomStart = Math.max(0, v);
            rangeLabel.textContent = fmtFullDate(DATA.timeline.dates[state.zoomStart]) + ' → ' + fmtFullDate(DATA.timeline.dates[state.zoomEnd]);
            renderAllPanes();
          },
        });
        var endInput = el('input', {
          type: 'range',
          min: minGap,
          max: total - 1,
          value: state.zoomEnd,
          'aria-label': 'Zoom end week',
          onInput: function (e) {
            var v = parseInt(e.target.value, 10);
            if (v < state.zoomStart + minGap) v = state.zoomStart + minGap;
            state.zoomEnd = Math.min(total - 1, v);
            rangeLabel.textContent = fmtFullDate(DATA.timeline.dates[state.zoomStart]) + ' → ' + fmtFullDate(DATA.timeline.dates[state.zoomEnd]);
            renderAllPanes();
          },
        });
        var startWrap = el('div', { className: 'zoom-slider-item' });
        startWrap.appendChild(el('span', { style: { fontSize: '11px', flexShrink: '0' } }, 'Start'));
        startWrap.appendChild(startInput);
        var endWrap = el('div', { className: 'zoom-slider-item' });
        endWrap.appendChild(el('span', { style: { fontSize: '11px', flexShrink: '0' } }, 'End'));
        endWrap.appendChild(endInput);
        sliders.appendChild(startWrap);
        sliders.appendChild(endWrap);
        zoomBar.appendChild(sliders);

        zoomBar.appendChild(el('button', {
          type: 'button',
          className: 'toggle-btn',
          style: { height: '26px', padding: '0 10px', fontSize: '11px' },
          onClick: function () {
            state.timeframe = 'max';
            state.zoomStart = 0;
            state.zoomEnd = total - 1;
            renderControls();
            renderAllPanes();
          },
        }, 'Reset Zoom'));
      }

      var jumpStrip = document.getElementById('pane-jump-strip');
      clear(jumpStrip);
      DATA.panes.forEach(function (pane, idx) {
        var link = el('a', {
          href: '#snap-pane-' + idx,
          className: 'pane-jump-link',
        });
        link.appendChild(el('span', { className: 'mono', style: { color: '#94A3B8' } }, String(idx + 1).padStart(2, '0')));
        link.appendChild(el('span', null, pane.shortLabel));
        jumpStrip.appendChild(link);
      });
    }
`;
