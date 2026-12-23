import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getGuidanceMappingForChartMetric,
  getPeerGuidanceDataKeys,
  isGuidanceDataKey,
  isGuidanceOverlaySupportedMetric,
} from './guidance/guidanceOverlayAnchors.ts';

describe('guidanceOverlayAnchors', () => {
  it('maps supported fundamental chart metrics to guidance metric + frequency + unit', () => {
    assert.deepEqual(getGuidanceMappingForChartMetric('q_sales'), {
      guidanceMetric: 'sales',
      frequency: 'quarterly',
      unit: 'Cr',
    });
    assert.deepEqual(getGuidanceMappingForChartMetric('ttm_eps'), {
      guidanceMetric: 'eps',
      frequency: 'yearly',
      unit: 'INR',
    });
    assert.deepEqual(getGuidanceMappingForChartMetric('y_opm'), {
      guidanceMetric: 'opm',
      frequency: 'yearly',
      unit: '%',
    });
    assert.deepEqual(getGuidanceMappingForChartMetric('ratio_inventory_days'), {
      guidanceMetric: 'inventory_days',
      frequency: 'yearly',
      unit: 'days',
    });
    assert.equal(getGuidanceMappingForChartMetric('stock_price'), null);
    assert.equal(getGuidanceMappingForChartMetric('val_q_pe'), null);
  });

  it('recognizes forward valuation metrics and guidance series keys', () => {
    assert.equal(isGuidanceOverlaySupportedMetric('val_fwd_pe'), true);
    assert.equal(isGuidanceOverlaySupportedMetric('val_fwd_ev_ebitda'), true);
    assert.equal(isGuidanceOverlaySupportedMetric('stock_price'), false);

    assert.deepEqual(getPeerGuidanceDataKeys('DMART'), {
      lowKey: 'guidLow__DMART',
      midKey: 'guidMid__DMART',
      highKey: 'guidHigh__DMART',
    });

    assert.equal(isGuidanceDataKey('guidMid'), true);
    assert.equal(isGuidanceDataKey('guidHigh__TCS'), true);
    assert.equal(isGuidanceDataKey('guidLow__DMART'), true);
    assert.equal(isGuidanceDataKey('stock_price__TCS'), false);
  });
});
