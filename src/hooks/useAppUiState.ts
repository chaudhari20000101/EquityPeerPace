import { useCallback, useState } from 'react';
import type { FeedbackCategory } from '../types/financial.ts';
import type { FeedbackModalTab } from '../components/CommunityFeedbackModal.tsx';
import type { PeerMatrixTab } from '../components/PeerComparisonMatrix.tsx';
import type { ScreenerUrlMode } from '../utils/studyUrlParams.ts';

export function useAppUiState() {
  const [isLauncherOpen, setIsLauncherOpen] = useState<boolean>(true);
  const [isNotesHubOpen, setIsNotesHubOpen] = useState<boolean>(false);
  const [isScreenerOpen, setIsScreenerOpen] = useState<boolean>(false);
  const [screenerMode, setScreenerMode] = useState<ScreenerUrlMode>('guidance');
  const [notesHubInitialTicker, setNotesHubInitialTicker] = useState<string | null>(null);
  const [activePeerMatrixTab, setActivePeerMatrixTab] = useState<PeerMatrixTab>('metrics');
  const [requestedPeerMatrixTab, setRequestedPeerMatrixTab] = useState<{
    tab: PeerMatrixTab;
    nonce: number;
  } | null>(null);

  const [marketExplorerModal, setMarketExplorerModal] = useState<{
    open: boolean;
    initialTickers?: string[];
  }>({ open: false });

  const [activeTrailSelection, setActiveTrailSelection] = useState<{
    ticker: string;
    entryId: string;
  } | null>(null);

  const [externalPromptModal, setExternalPromptModal] = useState<{
    open: boolean;
    ticker: string | null;
    scope: 'single' | 'batch';
    apiErrorReason: string | null;
  }>({
    open: false,
    ticker: null,
    scope: 'single',
    apiErrorReason: null,
  });

  const [htmlImportModal, setHtmlImportModal] = useState<{
    open: boolean;
    targetTicker: string | null;
  }>({ open: false, targetTicker: null });

  const [priceCsvModal, setPriceCsvModal] = useState<{
    open: boolean;
    targetTicker: string | null;
  }>({ open: false, targetTicker: null });

  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);

  const [feedbackModal, setFeedbackModal] = useState<{
    open: boolean;
    tab: FeedbackModalTab;
    category: FeedbackCategory;
    ticker: string | null;
  }>({
    open: false,
    tab: 'submit',
    category: 'feature_request',
    ticker: null,
  });

  const [adminModal, setAdminModal] = useState<{
    open: boolean;
    reason: string | null;
    pendingAction: ((token: string) => void) | null;
  }>({ open: false, reason: null, pendingAction: null });

  const closeAllOverlays = useCallback(() => {
    setMarketExplorerModal({ open: false });
    setFeedbackModal((prev) => ({ ...prev, open: false }));
    setAdminModal({ open: false, reason: null, pendingAction: null });
    setIsDocsOpen(false);
    setIsShortcutsOpen(false);
    setHtmlImportModal({ open: false, targetTicker: null });
    setPriceCsvModal({ open: false, targetTicker: null });
    setExternalPromptModal((prev) => ({
      ...prev,
      open: false,
      apiErrorReason: null,
    }));
    setActiveTrailSelection(null);
  }, []);

  return {
    isLauncherOpen,
    setIsLauncherOpen,
    isNotesHubOpen,
    setIsNotesHubOpen,
    isScreenerOpen,
    setIsScreenerOpen,
    screenerMode,
    setScreenerMode,
    notesHubInitialTicker,
    setNotesHubInitialTicker,
    activePeerMatrixTab,
    setActivePeerMatrixTab,
    requestedPeerMatrixTab,
    setRequestedPeerMatrixTab,
    marketExplorerModal,
    setMarketExplorerModal,
    activeTrailSelection,
    setActiveTrailSelection,
    externalPromptModal,
    setExternalPromptModal,
    htmlImportModal,
    setHtmlImportModal,
    priceCsvModal,
    setPriceCsvModal,
    isDocsOpen,
    setIsDocsOpen,
    isShortcutsOpen,
    setIsShortcutsOpen,
    feedbackModal,
    setFeedbackModal,
    adminModal,
    setAdminModal,
    closeAllOverlays,
  };
}
