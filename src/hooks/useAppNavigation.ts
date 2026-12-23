import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { CompanyPeerData, StudySectionId } from '../types/financial.ts';
import { saveCollapsedSectionsToStorage } from '../utils/chartEnhancements.ts';

interface UseAppNavigationParams {
  peersRef: MutableRefObject<CompanyPeerData[]>;
  focalTicker: string | null;
  isLauncherOpen: boolean;
  isNotesHubOpen: boolean;
  isScreenerOpen: boolean;
  closeAllOverlays: () => void;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setIsLauncherOpen: Dispatch<SetStateAction<boolean>>;
  setIsNotesHubOpen: Dispatch<SetStateAction<boolean>>;
  setIsScreenerOpen: Dispatch<SetStateAction<boolean>>;
  setIsDocsOpen: Dispatch<SetStateAction<boolean>>;
  setActiveTrailSelection: Dispatch<
    SetStateAction<{ ticker: string; entryId: string } | null>
  >;
  setNotesHubInitialTicker: Dispatch<SetStateAction<string | null>>;
  setCollapsedSections: Dispatch<
    SetStateAction<Partial<Record<StudySectionId, boolean>>>
  >;
  setHtmlImportModal: Dispatch<
    SetStateAction<{ open: boolean; targetTicker: string | null }>
  >;
  setPriceCsvModal: Dispatch<
    SetStateAction<{ open: boolean; targetTicker: string | null }>
  >;
  signOutUser: () => Promise<void>;
  setAdminTokenState: (token: string | null) => void;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<unknown>;
}

export function useAppNavigation({
  peersRef,
  focalTicker,
  isLauncherOpen,
  isNotesHubOpen,
  isScreenerOpen,
  closeAllOverlays,
  setValidationError,
  setPeerImportNotice,
  setIsLauncherOpen,
  setIsNotesHubOpen,
  setIsScreenerOpen,
  setIsDocsOpen,
  setActiveTrailSelection,
  setNotesHubInitialTicker,
  setCollapsedSections,
  setHtmlImportModal,
  setPriceCsvModal,
  signOutUser,
  setAdminTokenState,
  refreshAdminStatusFromServer,
}: UseAppNavigationParams) {
  const handleGoHome = useCallback(() => {
    closeAllOverlays();
    setValidationError(null);
    setPeerImportNotice(null);
    setIsLauncherOpen(true);
    setIsNotesHubOpen(false);
    setIsScreenerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [
    closeAllOverlays,
    setValidationError,
    setPeerImportNotice,
    setIsLauncherOpen,
    setIsNotesHubOpen,
    setIsScreenerOpen,
  ]);

  const handleOpenNotesHub = useCallback(
    (initialTicker?: string | null) => {
      setIsDocsOpen(false);
      setActiveTrailSelection(null);
      setIsScreenerOpen(false);
      setNotesHubInitialTicker(initialTicker ?? null);
      setIsNotesHubOpen(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setIsDocsOpen, setActiveTrailSelection, setIsScreenerOpen, setNotesHubInitialTicker, setIsNotesHubOpen],
  );

  const handleOpenScreener = useCallback(() => {
    setIsDocsOpen(false);
    setActiveTrailSelection(null);
    setIsNotesHubOpen(false);
    setIsScreenerOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [setIsDocsOpen, setActiveTrailSelection, setIsNotesHubOpen, setIsScreenerOpen]);

  const handleNavigateToSection = useCallback(
    (sectionId: StudySectionId) => {
      if (peersRef.current.length === 0) return;
      setCollapsedSections((prev) => {
        if (!prev[sectionId]) return prev;
        const next = { ...prev, [sectionId]: false };
        saveCollapsedSectionsToStorage(next);
        return next;
      });
      const scrollToTarget = () => {
        const el = document.getElementById(sectionId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };
      if (isLauncherOpen || isNotesHubOpen || isScreenerOpen) {
        setIsNotesHubOpen(false);
        setIsScreenerOpen(false);
        setIsLauncherOpen(false);
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(scrollToTarget);
        });
      } else {
        window.requestAnimationFrame(scrollToTarget);
      }
    },
    [
      peersRef,
      setCollapsedSections,
      isLauncherOpen,
      isNotesHubOpen,
      isScreenerOpen,
      setIsNotesHubOpen,
      setIsScreenerOpen,
      setIsLauncherOpen,
    ],
  );

  const handleSignOutAndGoHome = useCallback(async () => {
    await signOutUser();
    setAdminTokenState(null);
    await refreshAdminStatusFromServer(null);
    handleGoHome();
  }, [signOutUser, setAdminTokenState, refreshAdminStatusFromServer, handleGoHome]);

  const handleOpenImportHtml = useCallback(
    (targetTicker?: string) => {
      setHtmlImportModal({
        open: true,
        targetTicker: targetTicker ?? null,
      });
    },
    [setHtmlImportModal],
  );

  const handleOpenImportPriceCsv = useCallback(
    (targetTicker?: string) => {
      setPriceCsvModal({
        open: true,
        targetTicker: targetTicker ?? focalTicker ?? peersRef.current[0]?.ticker ?? null,
      });
    },
    [setPriceCsvModal, focalTicker, peersRef],
  );

  return {
    handleGoHome,
    handleOpenNotesHub,
    handleOpenScreener,
    handleNavigateToSection,
    handleSignOutAndGoHome,
    handleOpenImportHtml,
    handleOpenImportPriceCsv,
  };
}
