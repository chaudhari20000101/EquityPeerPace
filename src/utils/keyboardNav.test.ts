import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveRovingArrowIndex } from './keyboardNav.ts';

describe('keyboardNav', () => {
  it('wraps ArrowRight and ArrowLeft across bounds and supports Home/End', () => {
    assert.equal(resolveRovingArrowIndex('ArrowRight', 0, 3), 1);
    assert.equal(resolveRovingArrowIndex('ArrowRight', 2, 3), 0);
    assert.equal(resolveRovingArrowIndex('ArrowLeft', 0, 3), 2);
    assert.equal(resolveRovingArrowIndex('ArrowLeft', 2, 3), 1);
    assert.equal(resolveRovingArrowIndex('Home', 2, 3), 0);
    assert.equal(resolveRovingArrowIndex('End', 0, 3), 2);
  });

  it('returns null for empty lists or non-navigation keys and recovers from negative currentIndex', () => {
    assert.equal(resolveRovingArrowIndex('ArrowRight', 0, 0), null);
    assert.equal(resolveRovingArrowIndex('Enter', 0, 3), null);
    assert.equal(resolveRovingArrowIndex('Escape', 1, 3), null);
    assert.equal(resolveRovingArrowIndex('ArrowRight', -1, 3), 1);
  });
});
