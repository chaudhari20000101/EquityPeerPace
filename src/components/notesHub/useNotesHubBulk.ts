import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyBulkAddTag,
  applyBulkRemoveTag,
  areAllVisibleNotesSelected,
  collectTagsAcrossSelected,
  pruneNotesSelection,
  toggleAllVisibleNotesSelection,
  toggleNoteTickerSelection,
} from '../../utils/globalNotesBulk.ts';
import type { NotesHubRow } from '../../utils/globalNotesHub.ts';
import type {
  ConvictionLevel,
  ResearchStance,
  StockThesisNote,
  ThesisNotesMap,
} from '../../utils/researchThesis.ts';

interface UseNotesHubBulkOptions {
  notes: ThesisNotesMap;
  allRows: NotesHubRow[];
  visibleRows: NotesHubRow[];
  onUpdateNote: (ticker: string, patch: Partial<StockThesisNote>) => void;
  onClearNote: (ticker: string) => void;
  onOpenTickerInStudy: (ticker: string) => void;
  onOpenTickersInStudy?: (tickers: string[]) => void;
  onAfterClearTickers?: (cleared: ReadonlySet<string>) => void;
}

export function useNotesHubBulk({
  notes,
  allRows,
  visibleRows,
  onUpdateNote,
  onClearNote,
  onOpenTickerInStudy,
  onOpenTickersInStudy,
  onAfterClearTickers,
}: UseNotesHubBulkOptions) {
  const [selectedTickers, setSelectedTickers] = useState<Set<string>>(() => new Set());
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const showFeedback = useCallback((msg: string) => {
    setFeedbackMessage(msg);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setFeedbackMessage(null);
      timerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const validTickersKey = useMemo(
    () => allRows.map((r) => r.ticker).sort().join(','),
    [allRows],
  );

  useEffect(() => {
    setSelectedTickers((prev) => {
      if (prev.size === 0) return prev;
      const valid = new Set(validTickersKey ? validTickersKey.split(',') : []);
      const pruned = pruneNotesSelection(prev, valid);
      return pruned.size === prev.size ? prev : pruned;
    });
  }, [validTickersKey]);

  const allVisibleSelected = useMemo(
    () => areAllVisibleNotesSelected(selectedTickers, visibleRows),
    [selectedTickers, visibleRows],
  );

  const removableTags = useMemo(
    () => collectTagsAcrossSelected(allRows, selectedTickers),
    [allRows, selectedTickers],
  );

  const handleToggleRowSelect = useCallback((ticker: string) => {
    setSelectedTickers((prev) => toggleNoteTickerSelection(prev, ticker));
  }, []);

  const handleToggleSelectAllVisible = useCallback(() => {
    setSelectedTickers((prev) => toggleAllVisibleNotesSelection(prev, visibleRows));
  }, [visibleRows]);

  const handleClearSelection = useCallback(() => {
    setSelectedTickers(new Set());
  }, []);

  const handleBulkAddTag = useCallback(
    (rawTag: string) => {
      let updated = 0;
      for (const ticker of selectedTickers) {
        const note = notes[ticker];
        if (!note) continue;
        const nextTags = applyBulkAddTag(note, rawTag);
        if (nextTags) {
          onUpdateNote(ticker, { tags: nextTags });
          updated += 1;
        }
      }
      if (updated > 0) {
        showFeedback(`Added "${rawTag.trim()}" to ${updated} note${updated === 1 ? '' : 's'}`);
      } else {
        showFeedback(`No notes updated (tag already present or 8-tag limit reached)`);
      }
    },
    [selectedTickers, notes, onUpdateNote, showFeedback],
  );

  const handleBulkRemoveTag = useCallback(
    (rawTag: string) => {
      let updated = 0;
      for (const ticker of selectedTickers) {
        const note = notes[ticker];
        if (!note) continue;
        const nextTags = applyBulkRemoveTag(note, rawTag);
        if (nextTags) {
          onUpdateNote(ticker, { tags: nextTags });
          updated += 1;
        }
      }
      if (updated > 0) {
        showFeedback(`Removed "${rawTag}" from ${updated} note${updated === 1 ? '' : 's'}`);
      }
    },
    [selectedTickers, notes, onUpdateNote, showFeedback],
  );

  const handleBulkSetConviction = useCallback(
    (conviction: ConvictionLevel) => {
      const count = selectedTickers.size;
      if (count === 0) return;
      for (const ticker of selectedTickers) {
        onUpdateNote(ticker, { conviction });
      }
      showFeedback(`Set conviction to ${conviction} on ${count} note${count === 1 ? '' : 's'}`);
    },
    [selectedTickers, onUpdateNote, showFeedback],
  );

  const handleBulkSetStance = useCallback(
    (stance: ResearchStance) => {
      const count = selectedTickers.size;
      if (count === 0) return;
      for (const ticker of selectedTickers) {
        onUpdateNote(ticker, { stance });
      }
      showFeedback(`Set stance to ${stance} on ${count} note${count === 1 ? '' : 's'}`);
    },
    [selectedTickers, onUpdateNote, showFeedback],
  );

  const handleOpenSelectedStudy = useCallback(() => {
    const batch = Array.from(selectedTickers).slice(0, 16);
    if (batch.length === 0) return;
    if (onOpenTickersInStudy) onOpenTickersInStudy(batch);
    else onOpenTickerInStudy(batch[0]);
  }, [selectedTickers, onOpenTickersInStudy, onOpenTickerInStudy]);

  const handleBulkClearNotes = useCallback(() => {
    const cleared = new Set(selectedTickers);
    if (cleared.size === 0) return;
    for (const ticker of cleared) {
      onClearNote(ticker);
    }
    setSelectedTickers(new Set());
    onAfterClearTickers?.(cleared);
    showFeedback(`Cleared ${cleared.size} note${cleared.size === 1 ? '' : 's'}`);
  }, [selectedTickers, onClearNote, onAfterClearTickers, showFeedback]);

  return {
    selectedTickers,
    allVisibleSelected,
    removableTags,
    feedbackMessage,
    handleToggleRowSelect,
    handleToggleSelectAllVisible,
    handleClearSelection,
    handleBulkAddTag,
    handleBulkRemoveTag,
    handleBulkSetConviction,
    handleBulkSetStance,
    handleOpenSelectedStudy,
    handleBulkClearNotes,
  };
}
