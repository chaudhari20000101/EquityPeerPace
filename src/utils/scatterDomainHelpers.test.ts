import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeScatterDomains,
  formatScatterAxisVal,
  getScatterQuadrantName,
  getScatterQuadrantTone,
} from '../components/scatter/scatterDomainHelpers.ts';

describe('scatterDomainHelpers', () => {
  it('formats axis values rounded to one decimal place', () => {
    assert.equal(formatScatterAxisVal(24.36, 'x'), '24.4x');
    assert.equal(formatScatterAxisVal(18.04, '%'), '18%');
  });

  it('computes default domains when empty and clamps multiple xMin to zero', () => {
    assert.deepEqual(computeScatterDomains([], 'x'), {
      xMin: 0,
      xMax: 50,
      yMin: 0,
      yMax: 40,
    });

    const peDomain = computeScatterDomains(
      [
        { x: 10, y: 5 },
        { x: 20, y: 25 },
      ],
      'x',
    );
    assert.equal(peDomain.xMin >= 0, true);
    assert.equal(peDomain.xMax > 20, true);
    assert.equal(peDomain.yMin < 5, true);
    assert.equal(peDomain.yMax > 25, true);
  });

  it('maps quadrant labels and tone classes based on x-axis polarity', () => {
    const labels = {
      topLeft: 'Cheap & Fast',
      topRight: 'Pricey & Fast',
      bottomLeft: 'Cheap & Slow',
      bottomRight: 'Pricey & Slow',
    };
    assert.equal(getScatterQuadrantName('ideal', labels, true), 'Cheap & Fast');
    assert.equal(getScatterQuadrantName('ideal', labels, false), 'Pricey & Fast');
    assert.equal(getScatterQuadrantName('premium_growth', labels, true), 'Pricey & Fast');
    assert.equal(getScatterQuadrantName('caution', labels, true), 'Pricey & Slow');
    assert.match(getScatterQuadrantTone('ideal'), /emerald/);
    assert.match(getScatterQuadrantTone('caution'), /red/);
  });
});
