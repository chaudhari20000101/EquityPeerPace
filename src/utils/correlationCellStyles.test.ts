import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CORRELATION_LEGEND_STEPS,
  formatCorrelationValue,
  getCorrelationCellStyle,
} from './correlationCellStyles.ts';

test('CORRELATION_LEGEND_STEPS covers ordered inverse-to-positive spectrum', () => {
  assert.equal(CORRELATION_LEGEND_STEPS.length, 7);
  assert.deepEqual(
    CORRELATION_LEGEND_STEPS.map((s) => s.band),
    ['strong_neg', 'mod_neg', 'mild_neg', 'neutral', 'mild_pos', 'mod_pos', 'strong_pos'],
  );
});

test('getCorrelationCellStyle classifies every correlation band accurately', () => {
  assert.equal(getCorrelationCellStyle(0.5, true).band, 'diagonal');
  assert.equal(getCorrelationCellStyle(null, false).band, 'missing');
  assert.equal(getCorrelationCellStyle(Number.NaN, false).band, 'missing');
  assert.equal(getCorrelationCellStyle(0.7, false).band, 'strong_pos');
  assert.equal(getCorrelationCellStyle(0.35, false).band, 'mod_pos');
  assert.equal(getCorrelationCellStyle(0.15, false).band, 'mild_pos');
  assert.equal(getCorrelationCellStyle(0.0, false).band, 'neutral');
  assert.equal(getCorrelationCellStyle(-0.14, false).band, 'neutral');
  assert.equal(getCorrelationCellStyle(-0.15, false).band, 'mild_neg');
  assert.equal(getCorrelationCellStyle(-0.35, false).band, 'mod_neg');
  assert.equal(getCorrelationCellStyle(-0.7, false).band, 'strong_neg');
});

test('formatCorrelationValue formats diagonal, missing, positive, zero, and negative values', () => {
  assert.equal(formatCorrelationValue(null, true), '1.00');
  assert.equal(formatCorrelationValue(null, false), '—');
  assert.equal(formatCorrelationValue(Number.POSITIVE_INFINITY), '—');
  assert.equal(formatCorrelationValue(0.842), '+0.84');
  assert.equal(formatCorrelationValue(0), '0.00');
  assert.equal(formatCorrelationValue(-0.376), '-0.38');
});
