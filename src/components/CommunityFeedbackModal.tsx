import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowBigUp,
  Bug,
  CheckCircle2,
  Clock,
  Compass,
  Database,
  FileWarning,
  Home,
  Lightbulb,
  Loader2,
  Lock,
  LogIn,
  MessageSquare,
  MessageSquarePlus,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type {
  CompanyPeerData,
  FeedbackCategory,
  PublicRoadmapItem,
  PublicStockRequestItem,
  RoadmapStatus,
} from '../types/financial.ts';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_CATEGORY_LABELS,
  getOrCreateClientVoterKey,
  normalizeFeedbackTicker,
  ROADMAP_STATUSES,
  ROADMAP_STATUS_LABELS,
} from '../utils/feedback.ts';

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

function getCategoryIcon(category: FeedbackCategory) {
  switch (category) {
    case 'bug_report':
      return Bug;
    case 'feature_request':
      return Lightbulb;
    case 'stock_request':
      return TrendingUp;
    case 'guidance_correction':
      return FileWarning;
    case 'general_message':
      return MessageSquare;
  }
}

function getRoadmapStatusBadgeClass(status: RoadmapStatus): string {
  switch (status) {
    case 'in_progress':
      return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'planned':
      return 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    case 'shipped':
      return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'under_review':
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  });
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
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<{
    message: string;
    category: FeedbackCategory;
  } | null>(null);

  // Public Roadmap State
  const [roadmapItems, setRoadmapItems] = useState<PublicRoadmapItem[]>([]);
  const [roadmapLoading, setRoadmapLoading] = useState<boolean>(false);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);
  const [roadmapLoginPrompt, setRoadmapLoginPrompt] = useState<string | null>(null);
  const [roadmapStatusFilter, setRoadmapStatusFilter] = useState<RoadmapStatus | 'all'>('all');
  const [roadmapSort, setRoadmapSort] = useState<'top' | 'newest'>('top');
  const [votingId, setVotingId] = useState<string | null>(null);

  // Stock Queue State
  const [stockRequests, setStockRequests] = useState<PublicStockRequestItem[]>([]);
  const [stockQueueLoading, setStockQueueLoading] = useState<boolean>(false);
  const [stockQueueError, setStockQueueError] = useState<string | null>(null);
  const [quickTickerInput, setQuickTickerInput] = useState<string>('');
  const [quickTickerNote, setQuickTickerNote] = useState<string>('');
  const [quickSubmitting, setQuickSubmitting] = useState<boolean>(false);
  const [quickFeedbackNotice, setQuickFeedbackNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setCategory(initialCategory);
    setRequestedTicker(initialTicker || '');
    setSubmitError(null);
    setSubmitSuccess(null);
    setRoadmapLoginPrompt(null);
    setStockQueueError(null);
    setQuickFeedbackNotice(null);
    if (user?.email && !contactEmail) {
      setContactEmail(user.email);
    }
  }, [isOpen, initialTab, initialCategory, initialTicker, user?.email]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isLoggedIn) {
      setRoadmapLoginPrompt(null);
      setSubmitError((prev) =>
        prev && prev.toLowerCase().includes('sign in') ? null : prev,
      );
      setStockQueueError((prev) =>
        prev && prev.toLowerCase().includes('sign in') ? null : prev,
      );
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const buildAuthAndVoterHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      'x-voter-id': getOrCreateClientVoterKey(),
    };
    if (user) {
      const idToken = await getFreshIdToken();
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
    } else if (isAdminAuthenticated && adminToken) {
      headers.Authorization = `Bearer ${adminToken}`;
    }
    return headers;
  }, [user, getFreshIdToken, isAdminAuthenticated, adminToken]);

  const loadRoadmap = useCallback(
    async (sortMode = roadmapSort) => {
      setRoadmapLoading(true);
      setRoadmapError(null);
      try {
        const headers = await buildAuthAndVoterHeaders();
        const res = await fetch(`/api/roadmap?sort=${sortMode}`, { headers });
        const payload = (await res.json()) as { items?: PublicRoadmapItem[]; error?: string };
        if (!res.ok) throw new Error(payload.error || 'Unable to load feature roadmap.');
        setRoadmapItems(Array.isArray(payload.items) ? payload.items : []);
      } catch (err) {
        setRoadmapError(err instanceof Error ? err.message : 'Unable to load feature roadmap.');
      } finally {
        setRoadmapLoading(false);
      }
    },
    [buildAuthAndVoterHeaders, roadmapSort],
  );

  const loadStockQueue = useCallback(async () => {
    setStockQueueLoading(true);
    setStockQueueError(null);
    try {
      const res = await fetch('/api/stock-requests');
      const payload = (await res.json()) as { items?: PublicStockRequestItem[]; error?: string };
      if (!res.ok) throw new Error(payload.error || 'Unable to load stock request queue.');
      setStockRequests(Array.isArray(payload.items) ? payload.items : []);
    } catch (err) {
      setStockQueueError(err instanceof Error ? err.message : 'Unable to load stock request queue.');
    } finally {
      setStockQueueLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void loadRoadmap(roadmapSort);
    void loadStockQueue();
  }, [isOpen, loadRoadmap, loadStockQueue, roadmapSort]);

  const normalizedRequestedTicker = useMemo(
    () => normalizeFeedbackTicker(requestedTicker),
    [requestedTicker],
  );
  const alreadyCachedRequestedPeer = normalizedRequestedTicker
    ? cachedPeersByTicker[normalizedRequestedTicker] ?? null
    : null;

  const filteredRoadmapItems = useMemo(() => {
    if (roadmapStatusFilter === 'all') return roadmapItems;
    return roadmapItems.filter((item) => item.roadmapStatus === roadmapStatusFilter);
  }, [roadmapItems, roadmapStatusFilter]);

  const pendingQueueCount = useMemo(
    () => stockRequests.filter((item) => item.status === 'pending').length,
    [stockRequests],
  );

  if (!isOpen) return null;

  const handleSubmitFeedback = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!isLoggedIn) {
      setSubmitError(
        'Please sign in with Google to request a new stock fetch or send a message to Admin.',
      );
      return;
    }

    setSubmitting(true);

    try {
      const headers = await buildAuthAndVoterHeaders();
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({
          category,
          title,
          description,
          requestedTicker:
            category === 'stock_request' || category === 'guidance_correction'
              ? requestedTicker
              : undefined,
          contactEmail: contactEmail.trim() || undefined,
          diagnostics: includeDiagnostics
            ? {
                activeTickers,
                focalTicker,
                theme: isDark ? 'dark' : 'light',
                peerCount,
              }
            : undefined,
        }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        error?: string;
        requiresLogin?: boolean;
        mergedExistingRequest?: boolean;
        roadmapItem?: PublicRoadmapItem;
        stockRequestItem?: PublicStockRequestItem;
      };
      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || `Failed to submit feedback (HTTP ${res.status}).`);
      }

      if (payload.roadmapItem) {
        setRoadmapItems((prev) => [payload.roadmapItem!, ...prev]);
      }
      if (payload.stockRequestItem) {
        void loadStockQueue();
      }

      setTitle('');
      setDescription('');
      if (category === 'stock_request') setRequestedTicker('');

      const successMsg =
        category === 'feature_request'
          ? 'Feature request published to the public Upvoting Roadmap & sent to Admin!'
          : category === 'stock_request'
            ? payload.mergedExistingRequest
              ? 'Another user already requested this ticker — your vote incremented its queue demand count!'
              : 'Stock fetch request added to the queue for Admin review.'
            : 'Sent privately to the Admin Inbox. Thank you for helping improve EquityPeerPace!';

      setSubmitSuccess({ message: successMsg, category });
      onFeedbackSubmitted?.();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to send feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleUpvote = async (item: PublicRoadmapItem) => {
    if (!isLoggedIn) {
      setRoadmapLoginPrompt('Please sign in with Google to upvote feature requests.');
      return;
    }
    if (votingId) return;
    setRoadmapLoginPrompt(null);
    setVotingId(item.id);
    const optimisticUpvoted = !item.hasUpvoted;
    const optimisticCount = Math.max(0, item.upvoteCount + (optimisticUpvoted ? 1 : -1));
    setRoadmapItems((prev) =>
      prev.map((row) =>
        row.id === item.id
          ? { ...row, hasUpvoted: optimisticUpvoted, upvoteCount: optimisticCount }
          : row,
      ),
    );

    try {
      const headers = await buildAuthAndVoterHeaders();
      const res = await fetch(`/api/roadmap/${encodeURIComponent(item.id)}/upvote`, {
        method: 'POST',
        headers,
      });
      const payload = (await res.json()) as {
        item?: PublicRoadmapItem;
        error?: string;
        requiresLogin?: boolean;
      };
      if (res.status === 401 || payload.requiresLogin) {
        setRoadmapLoginPrompt(
          payload.error || 'Please sign in with Google to upvote feature requests.',
        );
        throw new Error(payload.error || 'Sign in required.');
      }
      if (!res.ok || !payload.item) {
        throw new Error(payload.error || 'Failed to save vote.');
      }
      setRoadmapItems((prev) =>
        prev.map((row) => (row.id === item.id ? payload.item! : row)),
      );
    } catch {
      // Revert optimistic toggle if request fails
      setRoadmapItems((prev) => prev.map((row) => (row.id === item.id ? item : row)));
    } finally {
      setVotingId(null);
    }
  };

  const handleQuickStockRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) {
      setStockQueueError('Please sign in with Google to request a new stock fetch.');
      return;
    }
    const normalized = normalizeFeedbackTicker(quickTickerInput);
    if (!normalized) {
      setStockQueueError('Enter a valid NSE/BSE ticker symbol (e.g. DMART, TATAMOTORS).');
      return;
    }
    setStockQueueError(null);
    setQuickFeedbackNotice(null);
    setQuickSubmitting(true);

    try {
      const headers = await buildAuthAndVoterHeaders();
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({
          category: 'stock_request',
          requestedTicker: normalized,
          title: `Fetch stock data: ${normalized}`,
          description:
            quickTickerNote.trim() ||
            `Requested Admin fetch for ${normalized} fundamentals and weekly price history.`,
          diagnostics: {
            activeTickers,
            focalTicker,
            theme: isDark ? 'dark' : 'light',
            peerCount,
          },
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        error?: string;
        mergedExistingRequest?: boolean;
      };
      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || 'Unable to queue stock request.');
      }
      setQuickTickerInput('');
      setQuickTickerNote('');
      setQuickFeedbackNotice(
        payload.mergedExistingRequest
          ? `Boosted existing request count for ${normalized}.`
          : `Added ${normalized} to the Admin fetch queue.`,
      );
      await loadStockQueue();
      onFeedbackSubmitted?.();
    } catch (err) {
      setStockQueueError(err instanceof Error ? err.message : 'Unable to submit stock request.');
    } finally {
      setQuickSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="community-feedback-modal-title"
      data-testid="community-feedback-modal"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="community-feedback-modal-title"
                className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                Feedback, Feature Roadmap &amp; Stock Requests
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Bug reports go privately to Admin · Feature ideas join the public upvote board
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                data-testid="feedback-modal-home-btn"
                title="Close and go to Home"
                className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Home</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close feedback modal"
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className="px-5 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto bg-slate-50/70 dark:bg-slate-950/40 shrink-0"
          role="tablist"
          aria-label="Feedback sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'submit'}
            data-testid="feedback-tab-submit"
            onClick={() => setActiveTab('submit')}
            className={`inline-flex items-center gap-1.5 pb-2.5 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'submit'
                ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Send Feedback / Bug</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'roadmap'}
            data-testid="feedback-tab-roadmap"
            onClick={() => setActiveTab('roadmap')}
            className={`inline-flex items-center gap-1.5 pb-2.5 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'roadmap'
                ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Feature Roadmap</span>
            <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {roadmapItems.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'stock_queue'}
            data-testid="feedback-tab-stock-queue"
            onClick={() => setActiveTab('stock_queue')}
            className={`inline-flex items-center gap-1.5 pb-2.5 px-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'stock_queue'
                ? 'border-blue-700 dark:border-blue-400 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Stock Request Queue</span>
            {pendingQueueCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300">
                {pendingQueueCount}
              </span>
            )}
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {activeTab === 'submit' && (
            <form onSubmit={handleSubmitFeedback} className="space-y-4">
              {!isLoggedIn && (
                <div
                  role="status"
                  data-testid="feedback-login-required"
                  className="p-3.5 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50/90 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100 space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="font-semibold text-xs">
                        Sign in required to request new stocks or message Admin
                      </p>
                      <p className="text-[11px] text-blue-900/90 dark:text-blue-200/90 leading-relaxed">
                        Browsing already-fetched stocks, charts, peer matrices, and public boards is
                        open to Guests. Sign in with Google before sending a fetch request, bug
                        report, feature idea, or Admin message.
                      </p>
                      {authError && (
                        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-amber-800 dark:text-amber-200 font-medium">
                          <span>{authError}</span>
                          <button
                            type="button"
                            onClick={clearAuthError}
                            className="underline shrink-0 cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      disabled={isSigningIn}
                      data-testid="feedback-google-signin-btn"
                      className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isSigningIn ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
                    </button>
                    {onOpenAdminLogin && (
                      <button
                        type="button"
                        onClick={onOpenAdminLogin}
                        data-testid="feedback-admin-login-btn"
                        className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-blue-900 dark:text-blue-200 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 hover:bg-blue-50 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Or unlock Admin</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Category Selection */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  What would you like to send?
                </span>
                <div className="flex flex-wrap gap-2">
                  {FEEDBACK_CATEGORIES.map((cat) => {
                    const Icon = getCategoryIcon(cat);
                    const selected = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        data-testid={`feedback-cat-${cat}`}
                        onClick={() => {
                          setCategory(cat);
                          setSubmitError(null);
                          setSubmitSuccess(null);
                        }}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-blue-700 dark:bg-blue-600 border-blue-700 dark:border-blue-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{FEEDBACK_CATEGORY_LABELS[cat]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Privacy / Visibility Hint */}
              <div className="p-2.5 rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
                {category === 'feature_request' ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                    <span>
                      Feature ideas appear on the public <strong>Feature Roadmap</strong> so other
                      investors can upvote them. Emails and diagnostics always remain private.
                    </span>
                  </>
                ) : category === 'stock_request' ? (
                  <>
                    <TrendingUp className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                    <span>
                      Requested tickers join the public <strong>Stock Request Queue</strong> so
                      Admin can fetch &amp; cache them into the shared database for everyone.
                    </span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                    <span>
                      Sent privately to the <strong>Admin Inbox</strong> only (never shown publicly).
                    </span>
                  </>
                )}
              </div>

              {/* Conditional Ticker Field */}
              {(category === 'stock_request' || category === 'guidance_correction') && (
                <div>
                  <label
                    htmlFor="feedback-ticker-input"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    NSE / BSE Ticker Symbol {category === 'stock_request' ? '*' : '(Optional)'}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id="feedback-ticker-input"
                      type="text"
                      value={requestedTicker}
                      onChange={(e) => setRequestedTicker(e.target.value.toUpperCase())}
                      required={category === 'stock_request'}
                      placeholder="e.g. DMART, TATAMOTORS, BAJFINANCE"
                      data-testid="feedback-ticker-input"
                      className="w-64 h-9 px-3 text-xs font-mono uppercase bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {alreadyCachedRequestedPeer && (
                      <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-[11px]">
                        <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          <strong>{alreadyCachedRequestedPeer.ticker}</strong> is already cached in
                          DB!
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenTickerInStudy(alreadyCachedRequestedPeer.ticker);
                            onClose();
                          }}
                          className="font-semibold underline cursor-pointer"
                        >
                          Open Now
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Subject */}
              <div>
                <label
                  htmlFor="feedback-title-input"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Subject {category === 'stock_request' ? '(Optional — auto-filled if blank)' : '*'}
                </label>
                <input
                  id="feedback-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required={category !== 'stock_request'}
                  maxLength={120}
                  data-testid="feedback-title-input"
                  placeholder={
                    category === 'bug_report'
                      ? 'Short summary (e.g. Correlation label overlaps on mobile)'
                      : category === 'feature_request'
                        ? 'Short feature title (e.g. Export Peer Matrix to Excel)'
                        : category === 'stock_request'
                          ? 'Optional summary (e.g. Add DMART for retail comparison)'
                          : category === 'guidance_correction'
                            ? 'Which metric or quarter needs correction?'
                            : 'Subject of your message to Admin'
                  }
                  className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {/* Details */}
              <div>
                <label
                  htmlFor="feedback-description-input"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Details {category === 'stock_request' ? '(Optional)' : '*'}
                </label>
                <textarea
                  id="feedback-description-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required={category !== 'stock_request'}
                  rows={4}
                  maxLength={2000}
                  data-testid="feedback-description-input"
                  placeholder={
                    category === 'bug_report'
                      ? 'Steps to reproduce, what you expected, and what happened instead…'
                      : category === 'feature_request'
                        ? 'Describe the workflow or chart capability that would save you research time…'
                        : category === 'stock_request'
                          ? 'Optional: which peer study you want this stock for, or Screener.in URL note…'
                          : category === 'guidance_correction'
                            ? 'Share the concall/PPT quarter, expected range, or source link…'
                            : 'Write your message or question for the site Admin…'
                  }
                  className="w-full p-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
                />
              </div>

              {/* Optional Reply Email + Workspace Diagnostics Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="feedback-email-input"
                    className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Reply Email (Optional · Admin-only)
                  </label>
                  <input
                    id="feedback-email-input"
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    maxLength={160}
                    data-testid="feedback-email-input"
                    placeholder="you@example.com (if you want a reply)"
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="flex flex-col justify-end">
                  <label className="inline-flex items-start gap-2 p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeDiagnostics}
                      onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                    />
                    <span className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      Attach workspace context for Admin debugging
                      <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {activeTickers.length > 0
                          ? `Basket: ${activeTickers.slice(0, 4).join(', ')}${activeTickers.length > 4 ? '…' : ''}`
                          : 'Launcher view'}{' '}
                        · {isDark ? 'Dark' : 'Light'}
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              {submitSuccess && (
                <div
                  role="status"
                  data-testid="feedback-submit-success"
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span>{submitSuccess.message}</span>
                  </div>
                  {submitSuccess.category === 'feature_request' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('roadmap')}
                      className="text-xs font-semibold underline cursor-pointer"
                    >
                      View in Roadmap →
                    </button>
                  )}
                  {submitSuccess.category === 'stock_request' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('stock_queue')}
                      className="text-xs font-semibold underline cursor-pointer"
                    >
                      View Queue →
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 px-3.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting || !isLoggedIn}
                  data-testid="feedback-submit-btn"
                  title={
                    !isLoggedIn
                      ? 'Sign in with Google above to submit requests or messages'
                      : undefined
                  }
                  className="inline-flex items-center gap-1.5 h-9 px-4 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : !isLoggedIn ? (
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {submitting ? 'Sending…' : !isLoggedIn ? 'Sign in to Submit' : 'Submit'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {activeTab === 'roadmap' && (
            <div className="space-y-4">
              {/* Filter & Sort Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRoadmapStatusFilter('all')}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                      roadmapStatusFilter === 'all'
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 border-slate-900 dark:border-slate-100'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    All ({roadmapItems.length})
                  </button>
                  {ROADMAP_STATUSES.map((status) => {
                    const count = roadmapItems.filter((i) => i.roadmapStatus === status).length;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setRoadmapStatusFilter(status)}
                        className={`h-7 px-2.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                          roadmapStatusFilter === status
                            ? 'bg-blue-700 dark:bg-blue-600 text-white border-blue-700 dark:border-blue-600'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {ROADMAP_STATUS_LABELS[status]} ({count})
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Sort roadmap items"
                    value={roadmapSort}
                    onChange={(e) =>
                      setRoadmapSort(e.target.value === 'newest' ? 'newest' : 'top')
                    }
                    className="h-7 px-2 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-200"
                  >
                    <option value="top">Most Upvoted</option>
                    <option value="newest">Newest First</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('feature_request');
                      setActiveTab('submit');
                    }}
                    className="inline-flex items-center gap-1 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>Suggest Feature</span>
                  </button>
                </div>
              </div>

              {roadmapLoginPrompt && !isLoggedIn && (
                <div
                  role="status"
                  data-testid="roadmap-login-prompt"
                  className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200"
                >
                  <div className="flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <span>{roadmapLoginPrompt}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    disabled={isSigningIn}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer disabled:opacity-60"
                  >
                    <LogIn className="w-3 h-3" aria-hidden="true" />
                    <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
                  </button>
                </div>
              )}

              {roadmapLoading && roadmapItems.length === 0 ? (
                <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Loading feature roadmap…</span>
                </div>
              ) : roadmapError ? (
                <div
                  role="alert"
                  className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
                >
                  {roadmapError}
                </div>
              ) : filteredRoadmapItems.length === 0 ? (
                <div className="p-8 text-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 space-y-2">
                  <Lightbulb className="w-6 h-6 mx-auto text-slate-400" aria-hidden="true" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    No feature requests in this stage yet
                  </p>
                  <p className="text-[11px]">
                    Be the first to suggest a chart, metric, or workflow improvement.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('feature_request');
                      setActiveTab('submit');
                    }}
                    className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Suggest Feature</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5" data-testid="roadmap-list">
                  {filteredRoadmapItems.map((item) => (
                    <div
                      key={item.id}
                      data-testid={`roadmap-item-${item.id}`}
                      className="flex items-start gap-3 p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70"
                    >
                      <button
                        type="button"
                        onClick={() => void handleToggleUpvote(item)}
                        aria-pressed={item.hasUpvoted}
                        data-testid={`roadmap-upvote-${item.id}`}
                        className={`w-12 py-1.5 rounded-md border flex flex-col items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          item.hasUpvoted
                            ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                        title={item.hasUpvoted ? 'Remove your upvote' : 'Upvote this feature request'}
                      >
                        <ArrowBigUp
                          className={`w-4 h-4 ${item.hasUpvoted ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                        <span className="font-mono text-xs font-bold tabular-nums">
                          {item.upvoteCount}
                        </span>
                      </button>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </h3>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${getRoadmapStatusBadgeClass(
                              item.roadmapStatus,
                            )}`}
                          >
                            {ROADMAP_STATUS_LABELS[item.roadmapStatus]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                          {item.description}
                        </p>
                        {item.adminReplyNote && (
                          <div className="p-2 rounded bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/70 text-[11px] text-blue-900 dark:text-blue-200">
                            <span className="font-semibold">Admin Note:</span>{' '}
                            {item.adminReplyNote}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400 dark:text-slate-500">
                          Suggested by {item.authorLabel} · {formatShortDate(item.createdAt)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'stock_queue' && (
            <div className="space-y-4">
              {/* Quick Inline Stock Request Bar */}
              <form
                onSubmit={handleQuickStockRequest}
                className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    <Compass className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                    <span>Request Missing NSE / BSE Stock for Admin Fetch</span>
                  </div>
                  {!isLoggedIn && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-800 dark:text-blue-300">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>Login required to submit requests</span>
                    </span>
                  )}
                </div>
                {!isLoggedIn && (
                  <div
                    data-testid="stock-queue-login-prompt"
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-[11px]"
                  >
                    <span>
                      Guests can browse the queue and open cached stocks below. Sign in with Google
                      to request a new stock fetch.
                    </span>
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      disabled={isSigningIn}
                      data-testid="stock-queue-login-btn"
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer disabled:opacity-60"
                    >
                      <LogIn className="w-3 h-3" aria-hidden="true" />
                      <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
                    </button>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={quickTickerInput}
                    onChange={(e) => setQuickTickerInput(e.target.value.toUpperCase())}
                    placeholder="Ticker (e.g. DMART)"
                    required
                    disabled={!isLoggedIn}
                    data-testid="quick-stock-request-ticker"
                    className="sm:w-40 h-8 px-2.5 text-xs font-mono uppercase bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
                  />
                  <input
                    type="text"
                    value={quickTickerNote}
                    onChange={(e) => setQuickTickerNote(e.target.value)}
                    placeholder="Optional note (e.g. Retail peer comparison)"
                    maxLength={240}
                    disabled={!isLoggedIn}
                    className="flex-1 h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={!isLoggedIn || quickSubmitting || !quickTickerInput.trim()}
                    data-testid="quick-stock-request-submit"
                    className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded whitespace-nowrap cursor-pointer"
                  >
                    {quickSubmitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : !isLoggedIn ? (
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{!isLoggedIn ? 'Sign in to Request' : 'Request Fetch'}</span>
                  </button>
                </div>
                {quickFeedbackNotice && (
                  <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    {quickFeedbackNotice}
                  </p>
                )}
                {stockQueueError && (
                  <p role="alert" className="text-[11px] font-medium text-red-700 dark:text-red-400">
                    {stockQueueError}
                  </p>
                )}
              </form>

              {stockQueueLoading && stockRequests.length === 0 ? (
                <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Loading stock request queue…</span>
                </div>
              ) : stockRequests.length === 0 ? (
                <div className="p-8 text-center rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 space-y-1.5">
                  <Clock className="w-6 h-6 mx-auto text-slate-400" aria-hidden="true" />
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    No pending stock requests right now
                  </p>
                  <p className="text-[11px]">
                    If an uncached stock fails for non-admin visitors, request its ticker above so
                    Admin can fetch and cache it once for everyone.
                  </p>
                </div>
              ) : (
                <div className="space-y-2" data-testid="stock-request-queue-list">
                  {stockRequests.map((reqItem) => (
                    <div
                      key={reqItem.id}
                      data-testid={`stock-queue-item-${reqItem.ticker}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                            {reqItem.ticker}
                          </span>
                          {reqItem.companyName && (
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                              · {reqItem.companyName}
                            </span>
                          )}
                          {reqItem.requestCount > 1 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              ×{reqItem.requestCount} requests
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                              reqItem.status === 'fetched'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : reqItem.status === 'declined'
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            }`}
                          >
                            {reqItem.status === 'fetched'
                              ? 'Fetched & Cached'
                              : reqItem.status === 'declined'
                                ? 'Declined'
                                : 'Pending Admin Fetch'}
                          </span>
                        </div>
                        {reqItem.note && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-pre-line">
                            {reqItem.note}
                          </p>
                        )}
                        {reqItem.adminReplyNote && (
                          <p className="text-[11px] text-blue-700 dark:text-blue-400">
                            <strong>Admin:</strong> {reqItem.adminReplyNote}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-slate-400">
                          {formatShortDate(reqItem.updatedAt)}
                        </span>
                        {reqItem.isCachedInDb && (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenTickerInStudy(reqItem.ticker);
                              onClose();
                            }}
                            className="h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer whitespace-nowrap"
                          >
                            Load in Study
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
