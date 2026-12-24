import { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';
import { KEYBOARD_SHORTCUT_GROUPS } from '../utils/keyboardShortcuts.ts';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px] p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="keyboard-shortcuts-title"
        data-testid="keyboard-shortcuts-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Keyboard className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
            <div>
              <h2
                id="keyboard-shortcuts-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Single-key shortcuts pause automatically while typing in inputs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts help"
            data-testid="close-shortcuts-modal-btn"
            className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1.5 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {KEYBOARD_SHORTCUT_GROUPS.map((group) => (
            <section key={group.id} aria-labelledby={`shortcut-group-${group.id}`} className="space-y-2">
              <h3
                id={`shortcut-group-${group.id}`}
                className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                {group.title}
              </h3>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
                {group.shortcuts.map((item) => (
                  <li
                    key={`${group.id}-${item.keys.join('-')}`}
                    className="px-3 py-2 flex items-center justify-between gap-3 bg-white dark:bg-slate-900 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-slate-800 dark:text-slate-200 font-medium">
                        {item.description}
                      </span>
                      {item.scope && (
                        <span className="ml-2 text-[10px] text-slate-400 dark:text-slate-500">
                          {item.scope}
                        </span>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((k, i) => (
                        <span key={k} className="inline-flex items-center gap-1">
                          {i > 0 && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500">
                              +
                            </span>
                          )}
                          <kbd className="inline-flex items-center justify-center min-w-[24px] h-5 px-1.5 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded shadow-[0_1px_0_rgba(15,23,42,0.08)]">
                            {k}
                          </kbd>
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Press ? anytime to toggle this reference</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
