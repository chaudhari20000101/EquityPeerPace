import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  KEYBOARD_SHORTCUT_GROUPS,
  isHelpShortcutKey,
  resolveStudySectionShortcut,
  shouldIgnoreShortcutEvent,
} from './keyboardShortcuts.ts';

describe('keyboardShortcuts', () => {
  it('resolves study section shortcuts 1-4 cleanly', () => {
    assert.equal(resolveStudySectionShortcut('1'), 'charts');
    assert.equal(resolveStudySectionShortcut('2'), 'comparison');
    assert.equal(resolveStudySectionShortcut('3'), 'guidance');
    assert.equal(resolveStudySectionShortcut('4'), 'financials');
    assert.equal(resolveStudySectionShortcut('5'), null);
    assert.equal(resolveStudySectionShortcut('a'), null);
  });

  it('detects help shortcut key "?" and Shift+/', () => {
    assert.equal(isHelpShortcutKey('?'), true);
    assert.equal(isHelpShortcutKey('/', true), true);
    assert.equal(isHelpShortcutKey('/', false), false);
    assert.equal(isHelpShortcutKey('h', false), false);
  });

  it('ignores shortcuts inside editable controls or with modifiers', () => {
    assert.equal(shouldIgnoreShortcutEvent({ ctrlKey: true, target: null }), true);
    assert.equal(shouldIgnoreShortcutEvent({ metaKey: true, target: null }), true);
    assert.equal(shouldIgnoreShortcutEvent({ altKey: true, target: null }), true);

    assert.equal(
      shouldIgnoreShortcutEvent({ target: { tagName: 'INPUT' } as unknown as EventTarget }),
      true,
    );
    assert.equal(
      shouldIgnoreShortcutEvent({ target: { tagName: 'textarea' } as unknown as EventTarget }),
      true,
    );
    assert.equal(
      shouldIgnoreShortcutEvent({ target: { tagName: 'SELECT' } as unknown as EventTarget }),
      true,
    );
    assert.equal(
      shouldIgnoreShortcutEvent({
        target: { tagName: 'DIV', isContentEditable: true } as unknown as EventTarget,
      }),
      true,
    );
    assert.equal(
      shouldIgnoreShortcutEvent({
        target: {
          tagName: 'DIV',
          getAttribute: (name: string) => (name === 'role' ? 'combobox' : null),
        } as unknown as EventTarget,
      }),
      true,
    );

    assert.equal(
      shouldIgnoreShortcutEvent({
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: {
          tagName: 'BODY',
          isContentEditable: false,
          getAttribute: () => null,
        } as unknown as EventTarget,
      }),
      false,
    );
  });

  it('exposes non-empty shortcut groups covering study navigation and help', () => {
    assert.ok(KEYBOARD_SHORTCUT_GROUPS.length >= 3);
    for (const group of KEYBOARD_SHORTCUT_GROUPS) {
      assert.ok(group.title.length > 0);
      assert.ok(group.shortcuts.length > 0);
      for (const item of group.shortcuts) {
        assert.ok(item.keys.length > 0);
        assert.ok(item.description.length > 0);
      }
    }
  });
});
