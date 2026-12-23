import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createCustomMetricKey,
  evaluateFormulaExpression,
  extractFormulaDependencies,
  validateCustomFormula,
} from './chartFormulaParser.ts';

const VALID_KEYS = new Set(['pe', 'roe', 'pb', 'ev_ebitda', 'eps']);

test('validateCustomFormula accepts valid arithmetic expressions and rejects invalid syntax', () => {
  assert.deepEqual(validateCustomFormula('pe / roe', VALID_KEYS), {
    valid: true,
    dependencies: ['pe', 'roe'],
  });
  assert.deepEqual(validateCustomFormula('(ev_ebitda + pb) * 0.5', VALID_KEYS), {
    valid: true,
    dependencies: ['ev_ebitda', 'pb'],
  });

  const emptyRes = validateCustomFormula('   ', VALID_KEYS);
  assert.equal(emptyRes.valid, false);

  const badIdent = validateCustomFormula('pe / unknown_var', VALID_KEYS);
  assert.equal(badIdent.valid, false);
  assert.match(String(badIdent.error), /unknown_var/i);

  const badParen = validateCustomFormula('(pe + pb', VALID_KEYS);
  assert.equal(badParen.valid, false);
});

test('extractFormulaDependencies returns deduplicated ordered variable names', () => {
  assert.deepEqual(extractFormulaDependencies('(pe / roe) + (pe * 0.1) + ev_ebitda', VALID_KEYS), [
    'pe',
    'roe',
    'ev_ebitda',
  ]);
});

test('evaluateFormulaExpression respects operator precedence, unary minus, and division safety', () => {
  const vars = { pe: 25, roe: 20, pb: 5, ev_ebitda: 18 };
  assert.equal(evaluateFormulaExpression('pe / roe', vars), 1.25);
  assert.equal(evaluateFormulaExpression('2 + 3 * 4', vars), 14);
  assert.equal(evaluateFormulaExpression('(2 + 3) * 4', vars), 20);
  assert.equal(evaluateFormulaExpression('-pb + pe', vars), 20);
  assert.equal(evaluateFormulaExpression('pe / 0', vars), null);
  assert.equal(evaluateFormulaExpression('pe / eps', vars), null);
});

test('createCustomMetricKey prefixes normalized slug cleanly', () => {
  assert.ok(createCustomMetricKey('P/E to ROE!').startsWith('custom_p_e_to_roe_'));
  assert.ok(createCustomMetricKey('   ').startsWith('custom_ratio_'));
});
