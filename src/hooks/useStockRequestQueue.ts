import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { PublicStockRequestItem } from '../types/financial.ts';
import { normalizeFeedbackTicker } from '../utils/feedback.ts';
import { postFeedbackSubmission } from './communityFeedbackApi.ts';

interface UseStockRequestQueueParams {
  isOpen: boolean;
  isLoggedIn: boolean;
  activeTickers: string[];
  focalTicker: string | null;
  isDark: boolean;
  peerCount: number;
  buildAuthAndVoterHeaders: () => Promise<Record<string, string>>;
  onFeedbackSubmitted?: () => void;
}

export function useStockRequestQueue({
  isOpen,
  isLoggedIn,
  activeTickers,
  focalTicker,
  isDark,
  peerCount,
  buildAuthAndVoterHeaders,
  onFeedbackSubmitted,
}: UseStockRequestQueueParams) {
  const [stockRequests, setStockRequests] = useState<PublicStockRequestItem[]>([]);
  const [stockQueueLoading, setStockQueueLoading] = useState<boolean>(false);
  const [stockQueueError, setStockQueueError] = useState<string | null>(null);
  const [quickTickerInput, setQuickTickerInput] = useState<string>('');
  const [quickTickerNote, setQuickTickerNote] = useState<string>('');
  const [quickSubmitting, setQuickSubmitting] = useState<boolean>(false);
  const [quickFeedbackNotice, setQuickFeedbackNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoggedIn) return;
    setStockQueueError((prev) =>
      prev && prev.toLowerCase().includes('sign in') ? null : prev,
    );
  }, [isLoggedIn]);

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
    void loadStockQueue();
  }, [isOpen, loadStockQueue]);

  const pendingQueueCount = useMemo(
    () => stockRequests.filter((item) => item.status === 'pending').length,
    [stockRequests],
  );

  const resetQueueNotices = useCallback(() => {
    setStockQueueError(null);
    setQuickFeedbackNotice(null);
  }, []);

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
    loadStockQueue,
    resetQueueNotices,
    handleQuickStockRequest,
  };
}
