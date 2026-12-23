export const SNAPSHOT_CLIENT_PANE_HELPERS_JS = `
    var crosshairUpdaters = [];

    function findFirstNonNull(arr, start, end) {
      for (var i = start; i <= end; i++) {
        var v = arr[i];
        if (typeof v === 'number' && isFinite(v)) return v;
      }
      return null;
    }

    function computeNiceDomain(minVal, maxVal) {
      if (!isFinite(minVal) || !isFinite(maxVal)) return [0, 100];
      if (minVal === maxVal) {
        var pad = Math.abs(minVal) * 0.1 || 5;
        return [minVal - pad, maxVal + pad];
      }
      var span = maxVal - minVal;
      var pad2 = span * 0.09;
      return [minVal - pad2, maxVal + pad2];
    }

    function setSyncedHover(localIdx, clientX, clientY, sourcePane) {
      state.hoveredIdx = localIdx;
      crosshairUpdaters.forEach(function (fn) { fn(localIdx); });
      if (localIdx === null || !sourcePane) {
        hideTooltip();
        return;
      }
      var globalIdx = state.zoomStart + localIdx;
      var dateStr = DATA.timeline.dates[globalIdx];
      var visPeers = getVisiblePeers();
      var isSingle = visPeers.length === 1;
      var effFair = !isSingle && state.fairComparison;

      showTooltip(clientX, clientY, function (box) {
        var head = el('div', { className: 'tt-head' });
        head.appendChild(el('span', null, fmtFullDate(dateStr)));
        head.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)', fontWeight: '500' } }, sourcePane.shortLabel));
        box.appendChild(head);

        visPeers.forEach(function (p) {
          var rawArr = sourcePane.rawSeriesByTicker[p.ticker] || [];
          var rawVal = rawArr[globalIdx];
          var plotVal = rawVal;
          if (effFair && rawVal !== null && rawVal !== undefined) {
            var base = findFirstNonNull(rawArr, state.zoomStart, state.zoomEnd);
            plotVal = (base !== null && base !== 0) ? ((rawVal - base) / Math.abs(base)) * 100 : null;
          }
          if (plotVal === null || plotVal === undefined) return;
          var row = el('div', { className: 'tt-row' });
          var left = el('span', { className: 'tt-left' });
          left.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color } }));
          left.appendChild(el('span', { className: 'mono' }, p.ticker));
          var right = el('span', { className: 'tt-val' }, fmtMetricVal(plotVal, sourcePane.unit, effFair));
          row.appendChild(left);
          row.appendChild(right);
          box.appendChild(row);
          if (effFair && rawVal !== null && rawVal !== undefined) {
            box.appendChild(el('div', { className: 'tt-sub', style: { textAlign: 'right', marginTop: '-2px', marginBottom: '2px' } },
              'Actual: ' + fmtMetricVal(rawVal, sourcePane.unit, false)));
          }
        });

        if (state.showGuidanceOverlay && sourcePane.hasGuidanceSeries) {
          visPeers.forEach(function (p) {
            var gSeries = sourcePane.guidanceByTicker[p.ticker];
            var marker = gSeries && gSeries.markers && gSeries.markers[globalIdx];
            if (!marker) return;
            var gBox = el('div', {
              style: {
                marginTop: '6px',
                paddingTop: '6px',
                borderTop: '1px dashed var(--border-strong)',
                fontSize: '11px',
              },
            });
            gBox.appendChild(el('div', { style: { fontWeight: '700', color: p.color } },
              p.ticker + ' Guidance · ' + marker.periodLabel + ' (' + marker.verdict.replace('_', '-') + ')'));
            gBox.appendChild(el('div', { className: 'mono', style: { color: 'var(--text-secondary)' } },
              'Low ' + fmtMetricVal(marker.low, sourcePane.unit, false) +
              ' · Mid ' + fmtMetricVal(marker.mid, sourcePane.unit, false) +
              ' · High ' + fmtMetricVal(marker.high, sourcePane.unit, false)));
            box.appendChild(gBox);
          });
        }
      });
    }

    function buildPaneHeaderCard(pane, paneIdx, effFair, useMultiY) {
      var card = el('div', {
        id: 'snap-pane-' + paneIdx,
        className: 'card pane-card',
        'data-testid': 'snap-pane-' + paneIdx,
        'data-pane-metric': pane.metric,
      });

      var head = el('div', { className: 'card-header' });
      var leftHead = el('div', { style: { display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px' } });
      var titleWrap = el('div', { className: 'pane-title' });
      titleWrap.appendChild(el('span', { className: 'pane-idx' }, String(paneIdx + 1).padStart(2, '0')));
      titleWrap.appendChild(el('span', null, pane.label));
      leftHead.appendChild(titleWrap);
      leftHead.appendChild(el('span', { className: 'pane-subtitle' },
        effFair ? 'Relative % change from window start' :
        useMultiY ? 'Independent peer-scaled Y-axes' :
        pane.isStepSeries ? 'Reported period actuals' : 'Weekly close'));
      head.appendChild(leftHead);
      card.appendChild(head);

      if (pane.derivationNote) {
        var noteEl = el('div', {
          style: {
            padding: '6px 14px',
            borderBottom: '1px solid var(--border)',
            background: 'rgba(245, 158, 11, 0.08)',
            fontSize: '11px',
            lineHeight: '1.35',
            color: 'var(--muted)',
          },
        });
        noteEl.appendChild(el('strong', { style: { color: 'var(--text)' } }, "How it's derived: "));
        noteEl.appendChild(document.createTextNode(pane.derivationNote));
        card.appendChild(noteEl);
      }
      return card;
    }

    function drawPaneAxesAndGrid(svg, opts) {
      var leftPeer = opts.visPeers[0];
      var leftDom = opts.useMultiY ? opts.domainByTicker[leftPeer.ticker] : opts.sharedDomain;
      var leftAxisColor = opts.useMultiY ? leftPeer.color : '#64748B';
      var tickSteps = 4;
      for (var t = 0; t <= tickSteps; t++) {
        var frac = t / tickSteps;
        var ty = opts.padT + (1 - frac) * opts.plotH;
        var tv = leftDom[0] + frac * (leftDom[1] - leftDom[0]);
        if (!opts.useMultiY) {
          svg.appendChild(svgEl('line', {
            x1: opts.padL, y1: ty, x2: opts.padL + opts.plotW, y2: ty,
            stroke: '#E2E8F0', 'stroke-dasharray': '3 3', 'stroke-width': 1,
          }));
        }
        svg.appendChild(svgEl('text', {
          x: opts.padL - 8, y: ty + 3.5, 'text-anchor': 'end',
          fill: leftAxisColor, 'font-size': 10.5, 'font-family': 'IBM Plex Mono, monospace',
        }, fmtAxisTick(tv, opts.pane.unit, opts.effFair)));
      }

      if (opts.useMultiY && opts.visPeers.length > 1) {
        var rightPeer = opts.visPeers[1];
        var rightDom = opts.domainByTicker[rightPeer.ticker] || opts.sharedDomain;
        for (var rt = 0; rt <= tickSteps; rt++) {
          var rFrac = rt / tickSteps;
          var rty = opts.padT + (1 - rFrac) * opts.plotH;
          var rtv = rightDom[0] + rFrac * (rightDom[1] - rightDom[0]);
          svg.appendChild(svgEl('text', {
            x: opts.padL + opts.plotW + 8, y: rty + 3.5, 'text-anchor': 'start',
            fill: rightPeer.color, 'font-size': 10.5, 'font-family': 'IBM Plex Mono, monospace',
          }, fmtAxisTick(rtv, opts.pane.unit, false)));
        }
      }

      svg.appendChild(svgEl('line', {
        x1: opts.padL, y1: opts.padT + opts.plotH, x2: opts.padL + opts.plotW, y2: opts.padT + opts.plotH,
        stroke: '#CBD5E1', 'stroke-width': 1,
      }));
      var xTickCount = Math.min(7, Math.max(2, Math.floor(opts.plotW / 115)));
      for (var xi = 0; xi < xTickCount; xi++) {
        var lIdx = Math.round((xi / (xTickCount - 1)) * (opts.sliceLen - 1));
        var lx = opts.xFor(lIdx);
        svg.appendChild(svgEl('text', {
          x: lx, y: opts.svgH - 7, 'text-anchor': xi === 0 ? 'start' : xi === xTickCount - 1 ? 'end' : 'middle',
          fill: '#64748B', 'font-size': 10.5, 'font-family': 'IBM Plex Mono, monospace',
        }, fmtShortDate(DATA.timeline.dates[state.zoomStart + lIdx])));
      }
    }
`;
