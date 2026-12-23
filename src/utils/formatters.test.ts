import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatCrores,
  formatCurrencyInr,
  formatFullDate,
  formatIndianNumber,
  formatMultiple,
  formatPercent,
  formatShortDate,
  getPeerColor,
  PEER_PALETTE,
  PEER_PALETTE_DARK,
} from './formatters.ts';

describe('formatters', () => {
  it('formats Indian numbers with lakh/crore grouping and null guards', () => {
    assert.equal(formatIndianNumber(1234567), '12,34,567');
    assert.equal(formatIndianNumber(1234.567, 2), '1,234.57');
    assert.equal(formatIndianNumber(null), '—');
    assert.equal(formatIndianNumber(undefined), '—');
    assert.equal(formatIndianNumber(Number.NaN), '—');
    assert.equal(formatIndianNumber(Number.POSITIVE_INFINITY), '—');
  });

  it('formats INR currency and Crores with negative sign placement', () => {
    assert.equal(formatCurrencyInr(12345.6, 1), '₹12,345.6');
    assert.equal(formatCurrencyInr(-500.25, 2), '-₹500.25');
    assert.equal(formatCurrencyInr(null), '—');

    assert.equal(formatCrores(150000), '₹1,50,000 Cr');
    assert.equal(formatCrores(-42.5, 1), '-₹42.5 Cr');
    assert.equal(formatCrores(undefined), '—');
  });

  it('formats percentages and multiples consistently', () => {
    assert.equal(formatPercent(18.45, 1), '18.4%');
    assert.equal(formatPercent(12.3, 1, true), '+12.3%');
    assert.equal(formatPercent(-4.2, 1, true), '-4.2%');
    assert.equal(formatPercent(0, 1, true), '0.0%');
    assert.equal(formatPercent(null), '—');

    assert.equal(formatMultiple(24.68, 1), '24.7x');
    assert.equal(formatMultiple(null), '—');
  });

  it('formats ISO dates into short and full labels and preserves malformed strings', () => {
    assert.equal(formatShortDate('2026-03-31'), "Mar '26");
    assert.equal(formatShortDate('2025-12-05'), "Dec '25");
    assert.equal(formatShortDate('2026-13-01'), '2026-13-01');
    assert.equal(formatShortDate('invalid'), 'invalid');

    assert.equal(formatFullDate('2026-03-05'), '5 Mar 2026');
    assert.equal(formatFullDate('2026-00-01'), '2026-00-01');
    assert.equal(formatFullDate('bad'), 'bad');
  });

  it('wraps peer palette colors deterministically for light and dark themes', () => {
    assert.equal(getPeerColor(0, false), PEER_PALETTE[0]);
    assert.equal(getPeerColor(PEER_PALETTE.length, false), PEER_PALETTE[0]);
    assert.equal(getPeerColor(1, true), PEER_PALETTE_DARK[1]);
    assert.equal(getPeerColor(PEER_PALETTE_DARK.length + 2, true), PEER_PALETTE_DARK[2]);
  });
});
