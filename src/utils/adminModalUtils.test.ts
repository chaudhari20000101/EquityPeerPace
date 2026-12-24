import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatInboxTimestamp,
  getInboxCategoryBadgeStyle,
} from '../components/admin/adminModalUtils.ts';

describe('adminModalUtils', () => {
  it('returns empty string for invalid timestamps and formats valid ISO strings', () => {
    assert.equal(formatInboxTimestamp('not-a-date'), '');
    const formatted = formatInboxTimestamp('2026-05-12T08:30:00.000Z');
    assert.ok(formatted.length > 0);
  });

  it('returns distinct Tailwind badge classes per feedback category', () => {
    assert.match(getInboxCategoryBadgeStyle('bug_report'), /red/);
    assert.match(getInboxCategoryBadgeStyle('stock_request'), /amber/);
    assert.match(getInboxCategoryBadgeStyle('feature_request'), /blue/);
    assert.match(getInboxCategoryBadgeStyle('guidance_correction'), /indigo/);
    assert.match(getInboxCategoryBadgeStyle('general_message'), /slate/);
  });
});
