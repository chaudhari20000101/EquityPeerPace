import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  coerceFrequency,
  coerceGuidanceBasis,
  coerceIsoDate,
  coerceMetric,
  coerceSectorType,
  coerceSourceType,
  coerceValueType,
  extractJsonBlock,
  isSafeHttpUrl,
  toFiniteNumberOrNull,
} from './guidance/guidanceCoercers.ts';

describe('guidanceCoercers', () => {
  it('validates http/https URLs and rejects unsafe protocols', () => {
    assert.equal(isSafeHttpUrl('https://www.bseindia.com/filing.pdf'), true);
    assert.equal(isSafeHttpUrl('http://example.com/a'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,hi'), false);
    assert.equal(isSafeHttpUrl('not-a-url'), false);
  });

  it('rounds finite numbers and strips percent signs safely', () => {
    assert.equal(toFiniteNumberOrNull(12.3456), 12.35);
    assert.equal(toFiniteNumberOrNull(' 18.4% '), 18.4);
    assert.equal(toFiniteNumberOrNull(Number.NaN), null);
    assert.equal(toFiniteNumberOrNull('abc'), null);
  });

  it('extracts fenced and raw JSON objects safely', () => {
    const fenced = 'Here you go:\n```json\n{"horizonLabel":"FY27E","salesGrowthPct":18}\n```\n';
    assert.deepEqual(extractJsonBlock(fenced), { horizonLabel: 'FY27E', salesGrowthPct: 18 });
    assert.deepEqual(extractJsonBlock('prefix {"opmPct":14.5} suffix'), { opmPct: 14.5 });
    assert.equal(extractJsonBlock('no json here'), null);
    assert.equal(extractJsonBlock('{broken json}'), null);
  });

  it('coerces metrics, frequencies, value types, bases, sources, sectors, and dates', () => {
    assert.equal(coerceMetric('Revenue'), 'sales');
    assert.equal(coerceMetric('EBITDA Margin'), 'opm');
    assert.equal(coerceMetric('PAT'), 'net_profit');
    assert.equal(coerceMetric('GNPA'), 'gross_npa');
    assert.equal(coerceMetric('unknown'), null);

    assert.equal(coerceFrequency('half_yearly', 'H1 FY26'), 'quarterly');
    assert.equal(coerceFrequency('', 'Sep 2025'), 'quarterly');
    assert.equal(coerceFrequency('', 'FY27E'), 'yearly');

    assert.equal(coerceValueType('', 'opm'), 'margin_pct');
    assert.equal(coerceValueType('', 'inventory_days'), 'days');
    assert.equal(coerceValueType('', 'eps'), 'eps_inr');
    assert.equal(coerceValueType('', 'capex'), 'absolute_cr');
    assert.equal(coerceValueType('', 'sales'), 'growth_pct');

    assert.equal(coerceGuidanceBasis('implied'), 'estimated');
    assert.equal(coerceGuidanceBasis('', 'derived from store count'), 'estimated');
    assert.equal(coerceGuidanceBasis('explicit'), 'direct');

    assert.equal(coerceSourceType('Investor Presentation Deck'), 'ppt');
    assert.equal(coerceSourceType('BSE Filing'), 'filing');
    assert.equal(coerceSourceType('Annual Report'), 'annual_report');
    assert.equal(coerceSourceType('random'), 'concall');

    assert.equal(coerceSectorType('specialty chemicals manufacturing'), 'manufacturing');
    assert.equal(coerceSectorType('grocery retail SSSG'), 'retail');
    assert.equal(coerceSectorType('IT services'), 'it_banks');
    assert.equal(coerceSectorType('misc'), 'general');

    assert.equal(coerceIsoDate('2026-02-06', '2026-01-01'), '2026-02-06');
    assert.equal(coerceIsoDate('invalid-date', '2026-01-01'), '2026-01-01');
  });
});
