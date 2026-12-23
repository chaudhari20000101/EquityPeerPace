import { SNAPSHOT_CLIENT_GUIDANCE_DRIFT_JS } from './snapshotClientGuidanceDrift.ts';

export const SNAPSHOT_CLIENT_GUIDANCE_JS = `
    // Section 3: Management Guidance (Read-Only)
    function fmtGuidanceUnitVal(v, metric, valueType) {
      if (v === null || v === undefined || !isFinite(v)) return '—';
      if (valueType === 'growth_pct') return fmtPct(v, 1, true);
      if (valueType === 'days' || metric === 'inventory_days') return fmtInrNum(v, 0) + 'd';
      if (valueType === 'margin_pct' || metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') return fmtPct(v, 1, false);
      if (valueType === 'eps_inr' || metric === 'eps') return fmtPrice(v, 1);
      return fmtCr(v, 0);
    }

    function renderGuidanceSection() {
      var cardsWrap = document.getElementById('guidance-peer-cards');
      clear(cardsWrap);
      DATA.peers.forEach(function (p) {
        var pg = DATA.guidanceByTicker[p.ticker];
        var isSel = state.focalTicker === p.ticker;
        var btn = el('button', {
          type: 'button',
          className: 'peer-card-btn' + (isSel ? ' selected' : ''),
          onClick: function () {
            state.focalTicker = p.ticker;
            renderPeerMatrixAndRadar();
            renderGuidanceSection();
            renderFinancials();
            renderAllPanes();
          },
        });
        var top = el('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } });
        var left = el('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } });
        left.appendChild(el('span', { className: 'swatch', style: { backgroundColor: p.color } }));
        left.appendChild(el('span', { className: 'mono', style: { fontWeight: '700', fontSize: '12.5px' } }, p.ticker));
        top.appendChild(left);
        var tier = pg && pg.heatmap ? pg.heatmap.reliabilityTier : 'Unrated';
        top.appendChild(el('span', { className: 'mono', style: { fontSize: '11px', color: 'var(--text-muted)' } },
          tier === 'Unrated' ? 'No 4Q Data' : tier + ' (' + pg.heatmap.withinOrBeatPct + '%)'));
        btn.appendChild(top);
        btn.appendChild(el('div', { style: { fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, p.companyName));
        cardsWrap.appendChild(btn);
      });

      var wb = document.getElementById('guidance-workbench');
      clear(wb);
      var activePeer = peerByTicker[state.focalTicker] || DATA.peers[0];
      var pg = DATA.guidanceByTicker[activePeer.ticker];
      if (!pg) return;

      // Top Credibility Strip (Read-Only)
      var topStrip = el('div', { className: 'card-header' });
      var metaLeft = el('div');
      var h3 = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '8px' } });
      h3.appendChild(el('strong', { style: { fontSize: '15px' } }, pg.companyName));
      h3.appendChild(el('span', { className: 'mono', style: { fontSize: '12px', color: 'var(--text-muted)' } }, pg.ticker));
      if (pg.horizonLabel) h3.appendChild(el('span', { style: { fontSize: '12px', color: 'var(--text-muted)' } }, '· Horizon ' + pg.horizonLabel));
      metaLeft.appendChild(h3);
      var cred = pg.credibility;
      var metCount = (cred ? cred.beatCount + cred.inRangeCount : 0);
      var evalCount = (cred ? cred.evaluatedCount : 0);
      metaLeft.appendChild(el('div', { style: { fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' } },
        'Style: ' + (cred ? cred.managementStyle : 'Unrated') +
        ' · Past Delivery: ' + (evalCount > 0 ? metCount + '/' + evalCount + ' Met or Beat' : 'Not evaluated yet') +
        ' · Entries: ' + pg.entries.length));
      topStrip.appendChild(metaLeft);
      wb.appendChild(topStrip);

      // 4-Quarter Reliability Heatmap (Read-Only)
      var hmSection = el('div', { style: { padding: '16px', borderBottom: '1px solid var(--border)' } });
      hmSection.appendChild(el('div', { style: { fontSize: '13.5px', fontWeight: '700', marginBottom: '10px' } },
        '4-Quarter Guidance Reliability Heatmap — ' + pg.ticker));
      var hmScroll = el('div', { className: 'table-scroll' });
      var hmGrid = el('div', { className: 'heatmap-grid', style: { minWidth: '720px' } });
      hmGrid.appendChild(el('div', { style: { fontSize: '11.5px', fontWeight: '600', color: 'var(--text-muted)' } }, 'Metric'));
      pg.heatmap.quarters.forEach(function (q) {
        hmGrid.appendChild(el('div', { className: 'mono', style: { fontSize: '11.5px', fontWeight: '700', color: 'var(--text-secondary)' } }, q.quarterLabel));
      });
      hmGrid.appendChild(el('div', { style: { fontSize: '11.5px', fontWeight: '600', color: 'var(--text-muted)', textAlign: 'right' } }, '4Q Hit Rate'));

      pg.heatmap.rows.forEach(function (row) {
        hmGrid.appendChild(el('div', { style: { fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)' } }, row.label));
        row.cells.forEach(function (cell) {
          var isEval = cell.status !== 'untracked' && cell.entryId;
          var cls = 'hm-cell' + (isEval ? ' clickable ' + cell.status : '');
          var box = el('div', {
            className: cls,
            onClick: isEval ? function () { openTrailDrawer(pg.ticker, cell.entryId); } : undefined,
          });
          if (isEval && cell.resolvedRange) {
            var topLine = el('div', { style: { display: 'flex', justifyContent: 'space-between', fontWeight: '700', fontSize: '11px' } });
            var verdictLabel = cell.status === 'beat' ? 'Beat' : cell.status === 'missed' ? 'Missed' : 'In Range';
            if (cell.guidanceBasis === 'estimated') verdictLabel += ' · Est.';
            topLine.appendChild(el('span', null, verdictLabel));
            topLine.appendChild(el('span', { className: 'mono' }, fmtPct(cell.variancePct, 1, true)));
            box.appendChild(topLine);
            box.appendChild(el('div', { className: 'mono', style: { fontSize: '10.5px', marginTop: '3px', opacity: '0.88' } },
              'Act ' + fmtGuidanceUnitVal(cell.actual, row.metric) + ' / ' +
              fmtGuidanceUnitVal(cell.resolvedRange.low, row.metric) + '–' +
              fmtGuidanceUnitVal(cell.resolvedRange.high, row.metric)));
          } else {
            box.appendChild(el('span', { style: { textAlign: 'center', color: '#94A3B8' } }, '—'));
          }
          hmGrid.appendChild(box);
        });
        var hitPct = row.evaluatedCount > 0 ? Math.round(((row.inRangeCount + row.beatCount) / row.evaluatedCount) * 100) : null;
        var hitText = row.evaluatedCount > 0 ? (row.inRangeCount + row.beatCount) + '/' + row.evaluatedCount + ' (' + hitPct + '%)' : '—';
        hmGrid.appendChild(el('div', { className: 'mono', style: { fontSize: '12px', fontWeight: '700', textAlign: 'right', color: row.evaluatedCount > 0 ? 'var(--emerald)' : '#94A3B8' } }, hitText));
      });
      hmScroll.appendChild(hmGrid);
      hmSection.appendChild(hmScroll);
      wb.appendChild(hmSection);

      // 4-Quarter Guidance Drift Trend Chart (Interactive Metric Toggles + SVG Line Chart)
      var driftSec = el('div', { style: { padding: '16px', borderBottom: '1px solid var(--border)' }, 'data-testid': 'snap-drift-section' });
      var driftHead = el('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' } });
      var dTitleWrap = el('div');
      var dTitle = el('div', { style: { fontSize: '13.5px', fontWeight: '700' } }, 'Guidance Drift Trend — ' + pg.ticker + ' (Last 4 Quarters)');
      if (pg.drift.overallAvgDriftPct !== null) {
        dTitle.appendChild(el('span', { className: 'mono', style: { fontSize: '12px', fontWeight: '600', marginLeft: '8px', color: pg.drift.overallAvgDriftPct > 0 ? 'var(--emerald)' : pg.drift.overallAvgDriftPct < 0 ? 'var(--red)' : 'var(--text-muted)' } },
          '· Avg Delta: ' + fmtPct(pg.drift.overallAvgDriftPct, 1, true)));
      }
      dTitleWrap.appendChild(dTitle);
      dTitleWrap.appendChild(el('div', { style: { fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' } },
        'Percentage delta between reported actuals and management midpoint · Above 0% = beat (conservative), below 0% = miss'));
      driftHead.appendChild(dTitleWrap);

      var toggleGroup = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } });
      var activeDriftMetrics = (pg.drift && Array.isArray(pg.drift.activeMetrics) && pg.drift.activeMetrics.length > 0)
        ? pg.drift.activeMetrics
        : ['sales', 'opm', 'net_profit', 'eps'];
      activeDriftMetrics.forEach(function (m) {
        var s = pg.drift.summaries[m];
        if (!s) return;
        var isOn = state.driftVisible.has(m);
        var btn = el('button', {
          type: 'button',
          className: 'toggle-btn' + (isOn ? ' active-dark' : ''),
          style: { height: '28px', padding: '0 10px', fontSize: '11.5px' },
          'data-testid': 'snap-drift-toggle-' + m,
          'aria-pressed': String(isOn),
          onClick: function () {
            if (state.driftVisible.has(m)) {
              if (state.driftVisible.size <= 1) return;
              state.driftVisible.delete(m);
            } else {
              state.driftVisible.add(m);
            }
            renderGuidanceSection();
          },
        });
        btn.appendChild(el('span', { className: 'swatch', style: { backgroundColor: s.color, width: '8px', height: '8px' } }));
        btn.appendChild(el('span', null, s.shortLabel));
        if (s.avgDriftPct !== null) {
          btn.appendChild(el('span', { className: 'mono', style: { fontSize: '10.5px', opacity: '0.85' } }, fmtPct(s.avgDriftPct, 1, true)));
        }
        toggleGroup.appendChild(btn);
      });
      driftHead.appendChild(toggleGroup);
      driftSec.appendChild(driftHead);

      if (pg.drift.totalEvaluatedPoints > 0) {
        var driftWrap = el('div', { style: { width: '100%' }, 'data-testid': 'snap-drift-chart' });
        driftSec.appendChild(driftWrap);
        renderDriftSvg(driftWrap, pg.drift);
      } else {
        driftSec.appendChild(el('div', {
          style: { padding: '20px', textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)', background: '#F8FAFC', border: '1px dashed var(--border-strong)', borderRadius: '6px' },
        }, 'No quarterly guidance midpoints were recorded for ' + pg.ticker + ' in this snapshot.'));
      }
      wb.appendChild(driftSec);

      // Read-Only Guidance Tabs (Ranges | Unit Drivers | Q1->Q4 Revision Matrix)
      var gTabs = el('div', { className: 'tab-bar' });
      [
        { id: 'ranges', label: 'Ranges & Promise vs. Delivery (' + pg.entries.length + ')' },
        { id: 'drivers', label: 'Unit Drivers & Attribution (' + pg.drivers.length + ')' },
        { id: 'revisions', label: 'Q1→Q4 Revision Trail Matrix' },
      ].forEach(function (t) {
        gTabs.appendChild(el('button', {
          type: 'button',
          className: 'tab-btn' + (state.guidanceTab === t.id ? ' active' : ''),
          onClick: function () { state.guidanceTab = t.id; renderGuidanceSection(); },
        }, t.label));
      });
      wb.appendChild(gTabs);

      var tabContent = el('div', { className: 'table-scroll' });
      if (state.guidanceTab === 'ranges') {
        if (pg.entries.length === 0) {
          tabContent.appendChild(el('div', { className: 'chart-empty' }, 'No structured guidance ranges recorded for ' + pg.ticker + ' in this snapshot.'));
        } else {
          var rt = el('table', { className: 'data-table' });
          var rth = el('thead');
          var rhr = el('tr');
          ['Period', 'Parameter', 'Phrasing', 'Low / Mid / High', 'Actual', 'Verdict', 'Trail'].forEach(function (c) { rhr.appendChild(el('th', null, c)); });
          rth.appendChild(rhr);
          rt.appendChild(rth);
          var rtb = el('tbody');
          pg.entries.forEach(function (entry) {
            var tr = el('tr');
            var latestRev = (entry.revisions && entry.revisions.length > 0) ? entry.revisions[entry.revisions.length - 1] : null;
            tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '600', color: 'var(--text)' } }, entry.periodLabel + ' (' + entry.frequency + ')'));
            var tdParam = el('td');
            tdParam.appendChild(el('div', { style: { fontWeight: '600', color: 'var(--text)' } }, fmtGuidanceMetricLabel(entry.metric)));
            tdParam.appendChild(el('div', { style: { fontSize: '11px', color: entry.guidanceBasis === 'estimated' ? '#B45309' : 'var(--text-muted)' } },
              entry.guidanceBasis === 'estimated' ? 'Estimated' : 'Direct'));
            tr.appendChild(tdParam);
            var tdPhrase = el('td', { style: { color: 'var(--text-muted)', maxWidth: '280px' } });
            tdPhrase.appendChild(el('div', null, entry.currentRange.rawPhrase || '—'));
            if (entry.derivationBasis) {
              tdPhrase.appendChild(el('div', { style: { fontSize: '11px', color: '#B45309', marginTop: '2px' } }, 'Basis: ' + entry.derivationBasis));
            }
            if (latestRev) {
              tdPhrase.appendChild(el('div', { style: { fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' } },
                fmtSpeakerText(latestRev) + ' · ' + fmtGuidanceSourceLabel(latestRev.sourceType)));
            }
            tr.appendChild(tdPhrase);
            tr.appendChild(el('td', { className: 'mono' },
              fmtGuidanceUnitVal(entry.currentRange.low, entry.metric, entry.valueType) + ' / ' +
              fmtGuidanceUnitVal(entry.currentRange.mid, entry.metric, entry.valueType) + ' / ' +
              fmtGuidanceUnitVal(entry.currentRange.high, entry.metric, entry.valueType)));
            tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '600', color: 'var(--text)' } },
              entry.evaluatedActual !== null ? fmtGuidanceUnitVal(entry.evaluatedActual, entry.metric) : '—'));
            var vCls = entry.evaluatedVerdict === 'beat' ? 'text-pos' : entry.evaluatedVerdict === 'missed' ? 'text-neg' : 'text-blue';
            var vText = entry.evaluatedVerdict === 'beat' ? 'Beat' : entry.evaluatedVerdict === 'missed' ? 'Missed' : entry.evaluatedVerdict === 'in_range' ? 'In-Range' : 'Forward';
            if (entry.evaluatedVariancePct !== null) vText += ' (' + fmtPct(entry.evaluatedVariancePct, 1, true) + ')';
            tr.appendChild(el('td', { className: 'mono ' + vCls, style: { fontWeight: '700' } }, vText));
            var tdAct = el('td');
            tdAct.appendChild(el('button', {
              type: 'button',
              className: 'toggle-btn',
              style: { height: '26px', padding: '0 9px', fontSize: '11px' },
              onClick: function () { openTrailDrawer(pg.ticker, entry.id); },
            }, 'Trail (' + entry.revisions.length + ')'));
            tr.appendChild(tdAct);
            rtb.appendChild(tr);
          });
          rt.appendChild(rtb);
          tabContent.appendChild(rt);
        }
      } else if (state.guidanceTab === 'drivers') {
        if (pg.drivers.length === 0) {
          tabContent.appendChild(el('div', { className: 'chart-empty' }, 'No unit drivers recorded for ' + pg.ticker + ' in this snapshot.'));
        } else {
          var dt = el('table', { className: 'data-table' });
          var dth = el('thead');
          var dhr = el('tr');
          ['Driver', 'Guided Range', 'Metrics', 'Source'].forEach(function (c) { dhr.appendChild(el('th', null, c)); });
          dth.appendChild(dhr);
          dt.appendChild(dth);
          var dtb = el('tbody');
          pg.drivers.forEach(function (drv) {
            var tr = el('tr');
            tr.appendChild(el('td', { style: { fontWeight: '600', color: 'var(--text)' } }, drv.driverName));
            tr.appendChild(el('td', { className: 'mono' }, drv.guidedRangeText));
            tr.appendChild(el('td', null, (drv.targetMetrics || []).join(', ')));
            var tdSrc = el('td');
            var cleanU = safeUrl(drv.sourceUrl);
            if (cleanU) {
              tdSrc.appendChild(el('a', { href: cleanU, target: '_blank', rel: 'noopener noreferrer', className: 'ext-link' }, drv.sourceTitle || drv.sourceDate));
            } else {
              tdSrc.textContent = (drv.speaker ? drv.speaker + ' · ' : '') + (drv.sourceTitle || drv.sourceDate || '—');
            }
            tr.appendChild(tdSrc);
            dtb.appendChild(tr);
          });
          dt.appendChild(dtb);
          tabContent.appendChild(dt);
        }
      } else {
        if (pg.revisionMatrixColumns.length === 0) {
          tabContent.appendChild(el('div', { className: 'chart-empty' }, 'No Q1→Q4 revision history recorded for ' + pg.ticker + '.'));
        } else {
          var mt = el('table', { className: 'data-table' });
          var mth = el('thead');
          var mhr = el('tr');
          mhr.appendChild(el('th', null, 'Target'));
          pg.revisionMatrixColumns.forEach(function (c) { mhr.appendChild(el('th', null, c)); });
          mth.appendChild(mhr);
          mt.appendChild(mth);
          var mtb = el('tbody');
          pg.entries.forEach(function (entry) {
            var tr = el('tr');
            tr.appendChild(el('td', { className: 'mono', style: { fontWeight: '600', color: 'var(--text)' } }, entry.periodLabel + ' · ' + entry.metric.toUpperCase()));
            pg.revisionMatrixColumns.forEach(function (col) {
              var rev = (entry.revisions || []).find(function (r) { return r.asOfQuarter === col; });
              tr.appendChild(el('td', { className: 'mono' }, rev ? (rev.low + '–' + rev.high + ' (' + rev.direction + ')') : '—'));
            });
            mtb.appendChild(tr);
          });
          mt.appendChild(mtb);
          tabContent.appendChild(mt);
        }
      }
      wb.appendChild(tabContent);
    }

    ${SNAPSHOT_CLIENT_GUIDANCE_DRIFT_JS}
`;
