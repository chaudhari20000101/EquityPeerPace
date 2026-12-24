import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildForwardMultipleTooltip,
  buildRoceRoeTitle,
  formatGuidedSalesText,
  getManagementStyleColor,
  renderDirectionSymbol,
} from '../components/peerMatrix/peerMatrixRowHelpers.ts';
import type { PeerHeatmapScores } from './peerMatrixHeatmap.ts';

describe('peerMatrixRowHelpers', () => {
  it('renders direction symbols and management style classes', () => {
    assert.equal(renderDirectionSymbol('raised')?.symbol, '↑');
    assert.equal(renderDirectionSymbol('lowered')?.symbol, '↓');
    assert.equal(renderDirectionSymbol('narrowed')?.symbol, '↔');
    assert.equal(renderDirectionSymbol(null), null);
    assert.match(getManagementStyleColor('Conservative'), /emerald/);
    assert.match(getManagementStyleColor('Aggressive'), /red/);
  });

  it('formats guided sales ranges and single-point targets', () => {
    assert.equal(formatGuidedSalesText(null), '—');
    assert.equal(formatGuidedSalesText({ low: 15, mid: 15, high: 15 }), '+15.0%');
    assert.equal(formatGuidedSalesText({ low: 12, mid: 15, high: 18 }), '+12.0% – +18.0%');
  });

  it('builds ROCE/ROE and forward multiple tooltips gracefully', () => {
    const hm: PeerHeatmapScores = {
      marketCapCr: null,
      stockPE: null,
      trailingEvEbitda: null,
      forwardPE: 25,
      forwardEvEbitda: null,
      ttmSales: null,
      ttmOpmPct: null,
      ttmPat: null,
      rocePct: 81,
      roePct: 62,
      roceRoeCombined: 71.5,
      guidedSalesMid: null,
      credibilityHitRate: null,
    };
    assert.equal(buildRoceRoeTitle(hm), 'ROCE: 81st pct · ROE: 62nd pct');
    assert.equal(
      buildForwardMultipleTooltip({
        label: 'Forward P/E',
        percentile: 25,
        range: { low: 20, high: 24 },
        horizonLabel: 'FY27E',
      }),
      'Forward P/E: 25th percentile in basket (lower is cheaper) · FY27E: 20.0x–24.0x',
    );
  });
});
