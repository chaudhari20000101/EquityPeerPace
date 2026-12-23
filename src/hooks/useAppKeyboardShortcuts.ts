import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { CompanyPeerData, StudySectionId } from '../types/financial.ts';
import {
  isHelpShortcutKey,
  resolveStudySectionShortcut,
  shouldIgnoreShortcutEvent,
} from '../utils/keyboardShortcuts.ts';

interface UseAppKeyboardShortcutsParams {
  peersRef: MutableRefObject<CompanyPeerData[]>;
  isDocsOpen: boolean;
  isShortcutsOpen: boolean;
  setIsShortcutsOpen: Dispatch<SetStateAction<boolean>>;
  handleNavigateToSection: (sectionId: StudySectionId) => void;
}

export function useAppKeyboardShortcuts({
  peersRef,
  isDocsOpen,
  isShortcutsOpen,
  setIsShortcutsOpen,
  handleNavigateToSection,
}: UseAppKeyboardShortcutsParams) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreShortcutEvent(event)) return;
      if (isHelpShortcutKey(event.key, event.shiftKey)) {
        event.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
        return;
      }
      if (peersRef.current.length > 0 && !isShortcutsOpen && !isDocsOpen) {
        const targetSection = resolveStudySectionShortcut(event.key);
        if (targetSection) {
          event.preventDefault();
          handleNavigateToSection(targetSection);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [peersRef, handleNavigateToSection, isDocsOpen, isShortcutsOpen, setIsShortcutsOpen]);
}
