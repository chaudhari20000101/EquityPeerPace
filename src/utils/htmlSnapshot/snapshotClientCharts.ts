import { SNAPSHOT_CLIENT_CORE_JS } from './snapshotClientCore.ts';
import { SNAPSHOT_CLIENT_CONTROLS_JS } from './snapshotClientControls.ts';
import { SNAPSHOT_CLIENT_PANE_HELPERS_JS } from './snapshotClientPaneHelpers.ts';

const SNAPSHOT_CLIENT_PANES_JS = `
    function renderAllPanes() {
      var stack = document.getElementById('pane-stack');
      clear(stack);
      crosshairUpdaters = [];

      var visPeers = getVisiblePeers();
      var isSingle = visPeers.length === 1;
      var effFair = !isSingle && state.fairComparison;
      var useMultiY = !isSingle && !effFair && state.multiYAxis;
      var sliceLen = Math.max(1, state.zoomEnd - state.zoomStart + 1);
      var containerWidth = Math.max(320, stack.clientWidth || 1100);

      DATA.panes.forEach(function (pane, paneIdx) {
        var card = buildPaneHeaderCard(pane, paneIdx, effFair, useMultiY);
        var wrap = el('div', { className: 'chart-wrap' });
        card.appendChild(wrap);
        stack.appendChild(card);

        var seriesByTicker = {};
        var guidancePlotByTicker = {};
        var anyPoint = false;
        var globalMin = Infinity;
        var globalMax = -Infinity;
        var domainByTicker = {};

        visPeers.forEach(function (p) {
          var rawArr = pane.rawSeriesByTicker[p.ticker] || [];
          var base = effFair ? findFirstNonNull(rawArr, state.zoomStart, state.zoomEnd) : null;
          var plotted = new Array(sliceLen);
          var pMin = Infinity;
          var pMax = -Infinity;

          for (var i = 0; i < sliceLen; i++) {
            var rv = rawArr[state.zoomStart + i];
            if (typeof rv === 'number' && isFinite(rv)) {
              var pv = effFair ? (base && base !== 0 ? ((rv - base) / Math.abs(base)) * 100 : null) : rv;
              plotted[i] = pv;
              if (pv !== null && isFinite(pv)) {
                anyPoint = true;
                if (pv < pMin) pMin = pv;
                if (pv > pMax) pMax = pv;
                if (pv < globalMin) globalMin = pv;
                if (pv > globalMax) globalMax = pv;
              }
            } else {
              plotted[i] = null;
            }
          }
          seriesByTicker[p.ticker] = plotted;

          if (state.showGuidanceOverlay && pane.hasGuidanceSeries && pane.guidanceByTicker[p.ticker]) {
            var gs = pane.guidanceByTicker[p.ticker];
            var gLow = new Array(sliceLen);
            var gMid = new Array(sliceLen);
            var gHigh = new Array(sliceLen);
            for (var j = 0; j < sliceLen; j++) {
              var gi = state.zoomStart + j;
              ['low', 'mid', 'high'].forEach(function (k) {
                var gv = gs[k][gi];
                var dest = k === 'low' ? gLow : k === 'mid' ? gMid : gHigh;
                if (typeof gv === 'number' && isFinite(gv)) {
                  var gpv = effFair ? (base && base !== 0 ? ((gv - base) / Math.abs(base)) * 100 : null) : gv;
                  dest[j] = gpv;
                  if (gpv !== null && isFinite(gpv)) {
                    anyPoint = true;
                    if (gpv < pMin) pMin = gpv;
                    if (gpv > pMax) pMax = gpv;
                    if (gpv < globalMin) globalMin = gpv;
                    if (gpv > globalMax) globalMax = gpv;
                  }
                } else {
                  dest[j] = null;
                }
              });
            }
            guidancePlotByTicker[p.ticker] = { low: gLow, mid: gMid, high: gHigh, markers: gs.markers || {} };
          }
          domainByTicker[p.ticker] = computeNiceDomain(pMin, pMax);
        });

        if (!anyPoint) {
          wrap.appendChild(el('div', { className: 'chart-empty' }, 'No reported data points for ' + pane.shortLabel + ' in the selected peer basket or timeframe.'));
          return;
        }

        var sharedDomain = computeNiceDomain(globalMin, globalMax);
        var svgW = Math.max(300, wrap.clientWidth - 20 || containerWidth - 24);
        var svgH = pane.metric === 'stock_price' ? 260 : 200;
        var multiRightPad = useMultiY && visPeers.length > 1 ? 56 : 20;
        var padL = 56;
        var padR = multiRightPad;
        var padT = 12;
        var padB = 26;
        var plotW = Math.max(120, svgW - padL - padR);
        var plotH = Math.max(90, svgH - padT - padB);

        var xFor = function (localI) {
          if (sliceLen <= 1) return padL;
          return padL + (localI / (sliceLen - 1)) * plotW;
        };
        var yFor = function (val, ticker) {
          var dom = useMultiY ? (domainByTicker[ticker] || sharedDomain) : sharedDomain;
          var span = dom[1] - dom[0] || 1;
          return padT + (1 - (val - dom[0]) / span) * plotH;
        };

        var svg = svgEl('svg', {
          class: 'chart-svg',
          viewBox: '0 0 ' + svgW + ' ' + svgH,
          width: svgW,
          height: svgH,
          role: 'img',
          'aria-label': pane.label + ' line chart',
        });

        drawPaneAxesAndGrid(svg, {
          visPeers: visPeers,
          pane: pane,
          effFair: effFair,
          useMultiY: useMultiY,
          domainByTicker: domainByTicker,
          sharedDomain: sharedDomain,
          sliceLen: sliceLen,
          svgH: svgH,
          padL: padL,
          padT: padT,
          plotW: plotW,
          plotH: plotH,
          xFor: xFor,
        });

        if (effFair && sharedDomain[0] <= 0 && sharedDomain[1] >= 0) {
          var zeroY = yFor(0, visPeers[0].ticker);
          svg.appendChild(svgEl('line', {
            x1: padL, y1: zeroY, x2: padL + plotW, y2: zeroY,
            stroke: '#94A3B8', 'stroke-dasharray': '4 4', 'stroke-width': 1.25,
          }));
        }

        var histBoundaryLocal = DATA.timeline.latestHistoricalIndex - state.zoomStart;
        if (state.showGuidanceOverlay && pane.hasGuidanceSeries && histBoundaryLocal > 0 && histBoundaryLocal < sliceLen - 1) {
          var bx = xFor(histBoundaryLocal);
          svg.appendChild(svgEl('line', {
            x1: bx, y1: padT, x2: bx, y2: padT + plotH,
            stroke: '#94A3B8', 'stroke-dasharray': '3 3', 'stroke-width': 1,
          }));
          svg.appendChild(svgEl('text', {
            x: bx + 4, y: padT + 11, fill: '#64748B', 'font-size': 9.5, 'font-family': 'IBM Plex Mono, monospace',
          }, 'Latest Reported'));
        }

        function buildPathD(arr, ticker) {
          var parts = [];
          var penDown = false;
          for (var i = 0; i < arr.length; i++) {
            var v = arr[i];
            if (typeof v === 'number' && isFinite(v)) {
              var x = xFor(i).toFixed(1);
              var y = yFor(v, ticker).toFixed(1);
              parts.push((penDown ? 'L' : 'M') + x + ',' + y);
              penDown = true;
            }
          }
          return parts.join(' ');
        }

        visPeers.forEach(function (p) {
          var arr = seriesByTicker[p.ticker];
          var d = buildPathD(arr, p.ticker);
          var isFocal = state.focalTicker === p.ticker;
          if (d) {
            svg.appendChild(svgEl('path', {
              d: d, fill: 'none', stroke: p.color,
              'stroke-width': isFocal ? 2.3 : 1.7,
              'stroke-linejoin': 'round', 'stroke-linecap': 'round',
            }));
          }
          if (pane.isStepSeries) {
            var dotsMap = pane.actualDotsByTicker[p.ticker] || {};
            for (var i = 0; i < sliceLen; i++) {
              var gIdx = state.zoomStart + i;
              if (dotsMap[gIdx] && typeof arr[i] === 'number' && isFinite(arr[i])) {
                svg.appendChild(svgEl('circle', {
                  cx: xFor(i), cy: yFor(arr[i], p.ticker),
                  r: isFocal ? 3.5 : 2.8, fill: p.color, stroke: '#FFFFFF', 'stroke-width': 1.3,
                }));
              }
            }
          }
        });

        if (state.showGuidanceOverlay && pane.hasGuidanceSeries) {
          visPeers.forEach(function (p) {
            var gp = guidancePlotByTicker[p.ticker];
            if (!gp) return;
            var dHigh = buildPathD(gp.high, p.ticker);
            var dLow = buildPathD(gp.low, p.ticker);
            var dMid = buildPathD(gp.mid, p.ticker);
            if (dHigh) svg.appendChild(svgEl('path', { d: dHigh, fill: 'none', stroke: p.color, 'stroke-opacity': 0.6, 'stroke-width': 1.25, 'stroke-dasharray': '3 3' }));
            if (dLow) svg.appendChild(svgEl('path', { d: dLow, fill: 'none', stroke: p.color, 'stroke-opacity': 0.6, 'stroke-width': 1.25, 'stroke-dasharray': '2 4' }));
            if (dMid) svg.appendChild(svgEl('path', { d: dMid, fill: 'none', stroke: p.color, 'stroke-opacity': 0.95, 'stroke-width': 1.9, 'stroke-dasharray': '6 3' }));

            Object.keys(gp.markers).forEach(function (gIdxStr) {
              var gIdx = parseInt(gIdxStr, 10);
              var lIdx = gIdx - state.zoomStart;
              if (lIdx < 0 || lIdx >= sliceLen) return;
              var midVal = gp.mid[lIdx];
              if (typeof midVal !== 'number' || !isFinite(midVal)) return;
              var marker = gp.markers[gIdx];
              var strokeColor = marker.isHistorical
                ? (marker.verdict === 'beat' ? '#15803D' : marker.verdict === 'missed' ? '#DC2626' : '#1D4ED8')
                : p.color;
              var dot = svgEl('circle', {
                cx: xFor(lIdx), cy: yFor(midVal, p.ticker), r: 5,
                fill: marker.isHistorical ? p.color : '#FFFFFF',
                stroke: strokeColor, 'stroke-width': 2,
                style: 'cursor:pointer',
              });
              dot.addEventListener('click', function (ev) {
                ev.stopPropagation();
                openTrailDrawer(marker.ticker, marker.entryId);
              });
              svg.appendChild(dot);
            });
          });
        }

        var crosshairLine = svgEl('line', {
          x1: 0, y1: padT, x2: 0, y2: padT + plotH,
          stroke: '#94A3B8', 'stroke-width': 1, 'stroke-dasharray': '3 3',
          style: 'display:none; pointer-events:none;',
        });
        svg.appendChild(crosshairLine);
        var hoverDotsG = svgEl('g', { style: 'pointer-events:none;' });
        svg.appendChild(hoverDotsG);

        crosshairUpdaters.push(function (localI) {
          clear(hoverDotsG);
          if (localI === null || localI < 0 || localI >= sliceLen) {
            crosshairLine.style.display = 'none';
            return;
          }
          var cx = xFor(localI);
          crosshairLine.setAttribute('x1', cx);
          crosshairLine.setAttribute('x2', cx);
          crosshairLine.style.display = '';
          visPeers.forEach(function (p) {
            var v = seriesByTicker[p.ticker][localI];
            if (typeof v === 'number' && isFinite(v)) {
              hoverDotsG.appendChild(svgEl('circle', {
                cx: cx, cy: yFor(v, p.ticker), r: 4.5,
                fill: p.color, stroke: '#FFFFFF', 'stroke-width': 1.8,
              }));
            }
          });
        });

        var hitRect = svgEl('rect', {
          x: padL, y: padT, width: plotW, height: plotH,
          fill: 'transparent', style: 'cursor:crosshair;',
        });
        hitRect.addEventListener('mousemove', function (ev) {
          var rect = svg.getBoundingClientRect();
          var relX = ((ev.clientX - rect.left) / (rect.width || 1)) * svgW;
          var norm = Math.max(0, Math.min(1, (relX - padL) / plotW));
          var lIdx = Math.round(norm * (sliceLen - 1));
          setSyncedHover(lIdx, ev.clientX, ev.clientY, pane);
        });
        hitRect.addEventListener('mouseleave', function () {
          setSyncedHover(null, 0, 0, null);
        });
        svg.appendChild(hitRect);

        wrap.appendChild(svg);
      });
    }
`;

export const SNAPSHOT_CLIENT_CHARTS_JS =
  SNAPSHOT_CLIENT_CORE_JS +
  SNAPSHOT_CLIENT_CONTROLS_JS +
  SNAPSHOT_CLIENT_PANE_HELPERS_JS +
  SNAPSHOT_CLIENT_PANES_JS;
