import type { StudySectionId } from '../types/financial.ts';

export interface KeyboardShortcutItem {
  keys: string[];
  description: string;
  scope?: string;
}

export interface KeyboardShortcutGroup {
  id: string;
  title: string;
  shortcuts: KeyboardShortcutItem[];
}

export const STUDY_SECTION_SHORTCUT_MAP: Readonly<Record<string, StudySectionId>> = {
  '1': 'charts',
  '2': 'comparison',
  '3': 'guidance',
  '4': 'financials',
};

/**
 * Only real, wired shortcuts in the application are listed here.
 */
export const KEYBOARD_SHORTCUT_GROUPS: KeyboardShortcutGroup[] = [
  {
    id: 'study-nav',
    title: 'Study Navigation',
    shortcuts: [
      { keys: ['1'], description: 'Jump to Charts section', scope: 'Active study' },
      { keys: ['2'], description: 'Jump to Side-by-Side Peer Matrix', scope: 'Active study' },
      { keys: ['3'], description: 'Jump to Management Guidance', scope: 'Active study' },
      { keys: ['4'], description: 'Jump to Financial Statements', scope: 'Active study' },
    ],
  },
  {
    id: 'tabs-tables',
    title: 'Tabs, Tables & Charts',
    shortcuts: [
      { keys: ['←', '→'], description: 'Switch tabs inside Peer Matrix tablist' },
      { keys: ['Home', 'End'], description: 'Jump to first or last Peer Matrix tab' },
      { keys: ['Enter', 'Space'], description: 'Select focused row or guidance marker' },
      { keys: ['Alt', 'Scroll'], description: 'Zoom Y-axis vertically inside a chart pane' },
    ],
  },
  {
    id: 'modals-help',
    title: 'Modals & Help',
    shortcuts: [
      { keys: ['?'], description: 'Open or close Keyboard Shortcuts help' },
      { keys: ['Esc'], description: 'Close active modal, drawer, or popover' },
    ],
  },
];

/**
 * Returns true when a keydown event originates inside an editable field
 * or uses system modifiers (Ctrl / Meta / Alt) so global single-key
 * shortcuts never interfere with typing or browser commands.
 */
export function shouldIgnoreShortcutEvent(event: {
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: EventTarget | null;
}): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return true;
  }
  const el = event.target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  } | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  const role = el.getAttribute?.('role');
  if (role === 'textbox' || role === 'combobox' || role === 'searchbox') return true;
  return false;
}

export function resolveStudySectionShortcut(key: string): StudySectionId | null {
  return STUDY_SECTION_SHORTCUT_MAP[key] ?? null;
}

export function isHelpShortcutKey(key: string, shiftKey = false): boolean {
  return key === '?' || (shiftKey && key === '/');
}
