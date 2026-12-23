import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  FeedbackCategory,
  PublicRoadmapItem,
  PublicStockRequestItem,
  RoadmapStatus,
} from '../types/financial.ts';
import {
  getOrCreateClientVoterKey,
  normalizeFeedbackTicker,
} from '../utils/feedback.ts';
import {
  formatFeedbackSuccessMessage,
  postFeedbackSubmission,
  postRoadmapUpvote,
} from './communityFeedbackApi.ts';

interface UseCommunityFeedbackDataParams {
  isOpen: boolean;
  isLoggedIn: boolean;
  userPresent: boolean;
  isAdminAuthenticated: boolean;
  adminToken: string | null;
  getFreshIdToken: () => Promise<string | null>;
  activeTickers: string[];
  focalTicker: string | null;
  peerCount: number;
  isDark: boolean;
  category: FeedbackCategory;
  requestedTicker: string;
  title: string;
  description: string;
  contactEmail: string;
  includeDiagnostics: boolean;
  setTitle: (val: string) => void;
  setDescription: (val: string) => void;
  setRequestedTicker: (val: string) => void;
  onFeedbackSubmitted?: () => void;
}

export function useCommunityFeedbackData({
  isOpen,
  isLoggedIn,
  userPresent,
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
}: UseCommunityFeedbackDataParams) {
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<{
    message: string;
    category: FeedbackCategory;
  } | null>(null);

  const [roadmapItems, setRoadmapItems] = useState<PublicRoadmapItem[]>([]);
  const [roadmapLoading, setRoadmapLoading] = useState<boolean>(false);
  const [roadmapError, setRoadmapError] = useState<string | null>(null);
  const [roadmapLoginPrompt, setRoadmapLoginPrompt] = useState<string | null>(null);
  const [roadmapStatusFilter, setRoadmapStatusFilter] = useState<RoadmapStatus | 'all'>('all');
  const [roadmapSort, setRoadmapSort] = useState<'top' | 'newest'>('top');
  const [votingId, setVotingId] = useState<string | null>(null);

  const [stockRequests, setStockRequests] = useState<PublicStockRequestItem[]>([]);
  const [stockQueueLoading, setStockQueueLoading] = useState<boolean>(false);
  const [stockQueueError, setStockQueueError] = useState<string | null>(null);
  const [quickTickerInput, setQuickTickerInput] = useState<string>('');
  const [quickTickerNote, setQuickTickerNote] = useState<string>('');
  const [quickSubmitting, setQuickSubmitting] = useState<boolean>(false);
  const [quickFeedbackNotice, setQuickFeedbackNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoggedIn) return;
    setRoadmapLoginPrompt(null);
    setSubmitError((prev) =>
      prev && prev.toLowerCase().includes('sign in') ? null : prev,
    );
    setStockQueueError((prev) =>
      prev && prev.toLowerCase().includes('sign in') ? null : prev,
    );
  }, [isLoggedIn]);

  const buildAuthAndVoterHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      'x-voter-id': getOrCreateClientVoterKey(),
    };
    if (userPresent) {
      const idToken = await getFreshIdToken();
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
    } else if (isAdminAuthenticated && adminToken) {
      headers.Authorization = `Bearer ${adminToken}`;
    }
    return headers;
  }, [userPresent, getFreshIdToken, isAdminAuthenticated, adminToken]);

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

  const filteredRoadmapItems = useMemo(() => {
    if (roadmapStatusFilter === 'all') return roadmapItems;
    return roadmapItems.filter((item) => item.roadmapStatus === roadmapStatusFilter);
  }, [roadmapItems, roadmapStatusFilter]);

  const pendingQueueCount = useMemo(
    () => stockRequests.filter((item) => item.status === 'pending').length,
    [stockRequests],
  );

  const resetNotices = useCallback(() => {
    setSubmitError(null);
    setSubmitSuccess(null);
    setRoadmapLoginPrompt(null);
    setStockQueueError(null);
    setQuickFeedbackNotice(null);
  }, []);

  const handleToggleUpvote = useCallback(
    async (item: PublicRoadmapItem) => {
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
        const { item: updatedItem } = await postRoadmapUpvote(headers, item.id);
        setRoadmapItems((prev) =>
          prev.map((row) => (row.id === item.id ? updatedItem : row)),
        );
      } catch (err) {
        if ((err as { requiresLogin?: boolean })?.requiresLogin) {
          setRoadmapLoginPrompt(
            err instanceof Error ? err.message : 'Please sign in with Google to upvote feature requests.',
          );
        }
        setRoadmapItems((prev) => prev.map((row) => (row.id === item.id ? item : row)));
      } finally {
        setVotingId(null);
      }
    },
    [isLoggedIn, votingId, buildAuthAndVoterHeaders],
  );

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
      const payload = await postFeedbackSubmission(headers, {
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
      });

      if (payload.roadmapItem) {
        setRoadmapItems((prev) => [payload.roadmapItem!, ...prev]);
      }
      if (payload.stockRequestItem) {
        void loadStockQueue();
      }

      setTitle('');
      setDescription('');
      if (category === 'stock_request') setRequestedTicker('');

      setSubmitSuccess({
        message: formatFeedbackSuccessMessage(category, payload.mergedExistingRequest),
        category,
      });
      onFeedbackSubmitted?.();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to send feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStockRequest = useCallback(
    async (e: FormEvent) => {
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
        const payload = await postFeedbackSubmission(headers, {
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
        });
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
    },
    [
      isLoggedIn,
      quickTickerInput,
      quickTickerNote,
      activeTickers,
      focalTicker,
      isDark,
      peerCount,
      buildAuthAndVoterHeaders,
      loadStockQueue,
      onFeedbackSubmitted,
    ],
  );

  return {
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
  };
}
