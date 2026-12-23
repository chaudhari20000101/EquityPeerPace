import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useCommunityFeedbackData } from '../hooks/useCommunityFeedbackData.ts';
import type { CompanyPeerData, FeedbackCategory } from '../types/financial.ts';
import { normalizeFeedbackTicker } from '../utils/feedback.ts';
import { FeedbackModalHeader } from './feedback/FeedbackModalHeader.tsx';
import { FeedbackRoadmapTab } from './feedback/FeedbackRoadmapTab.tsx';
import { FeedbackStockQueueTab } from './feedback/FeedbackStockQueueTab.tsx';
import { FeedbackSubmitTab } from './feedback/FeedbackSubmitTab.tsx';

export type FeedbackModalTab = 'submit' | 'roadmap' | 'stock_queue';

interface CommunityFeedbackModalProps {
  isOpen: boolean;
  initialTab?: FeedbackModalTab;
  initialCategory?: FeedbackCategory;
  initialTicker?: string | null;
  activeTickers: string[];
  focalTicker: string | null;
  peerCount: number;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  isAdminAuthenticated?: boolean;
  adminToken?: string | null;
  onOpenAdminLogin?: () => void;
  onGoHome?: () => void;
  onClose: () => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onFeedbackSubmitted?: () => void;
}

export function CommunityFeedbackModal({
  isOpen,
  initialTab = 'submit',
  initialCategory = 'feature_request',
  initialTicker = null,
  activeTickers,
  focalTicker,
  peerCount,
  cachedPeersByTicker,
  isAdminAuthenticated = false,
  adminToken = null,
  onOpenAdminLogin,
  onGoHome,
  onClose,
  onOpenTickerInStudy,
  onFeedbackSubmitted,
}: CommunityFeedbackModalProps) {
  const {
    user,
    authError,
    clearAuthError,
    isSigningIn,
    signInWithGoogle,
    getFreshIdToken,
  } = useAuth();
  const { isDark } = useTheme();
  const isLoggedIn = Boolean(user || isAdminAuthenticated);

  const [activeTab, setActiveTab] = useState<FeedbackModalTab>(initialTab);
  const [category, setCategory] = useState<FeedbackCategory>(initialCategory);
  const [requestedTicker, setRequestedTicker] = useState<string>(initialTicker || '');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState<boolean>(true);

  const {
    submitting,
    submitError,
    setSubmitError,
    submitSuccess,
    setSubmitSuccess,
    roadmapItems,
    filteredRoadmapItems,
    roadmapLoading,
    roadmapError,
    roadmapLoginPrompt,
    roadmapStatusFilter,
    setRoadmapStatusFilter,
    roadmapSort,
    setRoadmapSort,
    stockRequests,
    pendingQueueCount,
    stockQueueLoading,
    stockQueueError,
    quickTickerInput,
    setQuickTickerInput,
    quickTickerNote,
    setQuickTickerNote,
    quickSubmitting,
    quickFeedbackNotice,
    resetNotices,
    handleToggleUpvote,
    handleSubmitFeedback,
    handleQuickStockRequest,
  } = useCommunityFeedbackData({
    isOpen,
    isLoggedIn,
    userPresent: Boolean(user),
    isAdminAuthenticated,
    adminToken,
    getFreshIdToken,
    activeTickers,
    focalTicker,
    peerCount,
    isDark,
    category,
    requestedTicker,
    title,
    description,
    contactEmail,
    includeDiagnostics,
    setTitle,
    setDescription,
    setRequestedTicker,
    onFeedbackSubmitted,
  });

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setCategory(initialCategory);
    setRequestedTicker(initialTicker || '');
    resetNotices();
    if (user?.email && !contactEmail) {
      setContactEmail(user.email);
    }
  }, [isOpen, initialTab, initialCategory, initialTicker, user?.email, resetNotices]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const normalizedRequestedTicker = useMemo(
    () => normalizeFeedbackTicker(requestedTicker),
    [requestedTicker],
  );
  const alreadyCachedRequestedPeer = normalizedRequestedTicker
    ? cachedPeersByTicker[normalizedRequestedTicker] ?? null
    : null;

  const handleSignInClick = useCallback(() => {
    void signInWithGoogle();
  }, [signInWithGoogle]);

  const handleOpenTickerAndClose = useCallback(
    (ticker: string) => {
      onOpenTickerInStudy(ticker);
      onClose();
    },
    [onOpenTickerInStudy, onClose],
  );

  const handleSelectCategory = useCallback(
    (cat: FeedbackCategory) => {
      setCategory(cat);
      setSubmitError(null);
      setSubmitSuccess(null);
    },
    [setSubmitError, setSubmitSuccess],
  );

  const handleSuggestFeature = useCallback(() => {
    setCategory('feature_request');
    setActiveTab('submit');
  }, []);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="community-feedback-modal-title"
      data-testid="community-feedback-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl overflow-hidden">
        <FeedbackModalHeader
          activeTab={activeTab}
          roadmapCount={roadmapItems.length}
          pendingQueueCount={pendingQueueCount}
          onSelectTab={setActiveTab}
          onGoHome={onGoHome}
          onClose={onClose}
        />

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {activeTab === 'submit' && (
            <FeedbackSubmitTab
              isLoggedIn={isLoggedIn}
              isSigningIn={isSigningIn}
              authError={authError}
              clearAuthError={clearAuthError}
              onSignInWithGoogle={handleSignInClick}
              onOpenAdminLogin={onOpenAdminLogin}
              category={category}
              onSelectCategory={handleSelectCategory}
              requestedTicker={requestedTicker}
              onChangeRequestedTicker={setRequestedTicker}
              alreadyCachedRequestedPeer={alreadyCachedRequestedPeer}
              onOpenCachedPeer={handleOpenTickerAndClose}
              title={title}
              onChangeTitle={setTitle}
              description={description}
              onChangeDescription={setDescription}
              contactEmail={contactEmail}
              onChangeContactEmail={setContactEmail}
              includeDiagnostics={includeDiagnostics}
              onToggleIncludeDiagnostics={setIncludeDiagnostics}
              activeTickers={activeTickers}
              isDark={isDark}
              submitting={submitting}
              submitError={submitError}
              submitSuccess={submitSuccess}
              onGoToRoadmap={() => setActiveTab('roadmap')}
              onGoToStockQueue={() => setActiveTab('stock_queue')}
              onSubmit={(e) => void handleSubmitFeedback(e)}
              onClose={onClose}
            />
          )}

          {activeTab === 'roadmap' && (
            <FeedbackRoadmapTab
              items={roadmapItems}
              filteredItems={filteredRoadmapItems}
              loading={roadmapLoading}
              error={roadmapError}
              loginPrompt={roadmapLoginPrompt}
              isLoggedIn={isLoggedIn}
              isSigningIn={isSigningIn}
              statusFilter={roadmapStatusFilter}
              onChangeStatusFilter={setRoadmapStatusFilter}
              sortMode={roadmapSort}
              onChangeSortMode={setRoadmapSort}
              onToggleUpvote={(item) => void handleToggleUpvote(item)}
              onSignInWithGoogle={handleSignInClick}
              onSuggestFeature={handleSuggestFeature}
            />
          )}

          {activeTab === 'stock_queue' && (
            <FeedbackStockQueueTab
              stockRequests={stockRequests}
              loading={stockQueueLoading}
              error={stockQueueError}
              quickNotice={quickFeedbackNotice}
              quickTickerInput={quickTickerInput}
              onChangeQuickTickerInput={setQuickTickerInput}
              quickTickerNote={quickTickerNote}
              onChangeQuickTickerNote={setQuickTickerNote}
              quickSubmitting={quickSubmitting}
              isLoggedIn={isLoggedIn}
              isSigningIn={isSigningIn}
              onSignInWithGoogle={handleSignInClick}
              onSubmitQuickRequest={(e) => void handleQuickStockRequest(e)}
              onLoadInStudy={handleOpenTickerAndClose}
            />
          )}
        </div>
      </div>
    </div>
  );
}
