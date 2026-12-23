import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CORE_METRICS,
  METRIC_FILTER_OPTIONS,
  VERDICT_FILTER_OPTIONS,
  quarterBoxStyle,
  styleTextClass,
  tierBadgeClass,
} from '../components/guidance/scorecardStyles.ts';
import {
  formatActualValPdf,
  formatRangeTripletPdf,
  formatRangeValPdf,
  getDirectionStyle,
  getOriginLabel,
  getVerdictStyle,
} from './guidancePdf/pdfFormatHelpers.ts';

describe('scorecardStyles (split from GuidanceScorecardMatrix)', () => {
  it('exposes consistent core metrics and filter option lists', () => {
    assert.equal(CORE_METRICS.length, 5);
    assert.equal(METRIC_FILTER_OPTIONS[0].key, 'all');
    assert.equal(METRIC_FILTER_OPTIONS.length, CORE_METRICS.length + 1);
    assert.ok(VERDICT_FILTER_OPTIONS.some((o) => o.key === 'conservative'));
  });

  it('maps reliability tiers, management styles, and quarter statuses deterministically', () => {
    assert.match(tierBadgeClass('High'), /emerald/);
    assert.match(tierBadgeClass('Moderate'), /amber/);
    assert.match(tierBadgeClass('Low'), /red/);
    assert.match(tierBadgeClass('Unrated'), /slate/);

    assert.match(styleTextClass('Conservative'), /emerald/);
    assert.match(styleTextClass('Accurate'), /blue/);
    assert.match(styleTextClass('Aggressive'), /red/);
    assert.match(styleTextClass('Mixed'), /amber/);

    assert.equal(quarterBoxStyle('beat').shortText, 'Beat');
    assert.equal(quarterBoxStyle('in_range').shortText, 'In');
    assert.equal(quarterBoxStyle('missed').shortText, 'Miss');
    assert.equal(quarterBoxStyle('untracked').shortText, '—');
  });
});

describe('pdfFormatHelpers (used by split PDF audit & archive sections)', () => {
  it('formats guidance range triplets and actuals without non-WinAnsi rupee glyph', () => {
    const triplet = formatRangeTripletPdf(10, 12.5, 15, 'growth_pct');
    assert.match(triplet, /\+10\.0% \/ \+12\.5% \/ \+15\.0%/);

    const eps = formatRangeValPdf(42.5, 'eps_inr');
    assert.equal(eps.includes('₹'), false);
    assert.match(eps, /42\.5/);

    assert.match(formatActualValPdf(18.2, 'opm'), /18\.2%/);
    assert.match(formatActualValPdf(45, 'inventory_days'), /45 d/);
  });

  it('flips raised/lowered colors for lower-is-better metrics like Gross NPA', () => {
    const salesRaised = getDirectionStyle('raised', 'sales');
    const npaRaised = getDirectionStyle('raised', 'gross_npa');
    assert.deepEqual(salesRaised.rgb, [4, 120, 87]);
    assert.deepEqual(npaRaised.rgb, [185, 28, 28]);

    assert.equal(getVerdictStyle('beat').label, 'Beat');
    assert.equal(getVerdictStyle('missed').label, 'Missed');
    assert.equal(getVerdictStyle('pending').label, 'Forward');

    assert.equal(getOriginLabel('manual'), 'Manual');
    assert.equal(getOriginLabel('document'), 'Doc');
    assert.equal(getOriginLabel('ai'), 'AI');
  });
});
