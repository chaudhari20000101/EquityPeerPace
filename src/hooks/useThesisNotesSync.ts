import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CompanyPeerData } from '../types/financial.ts';
import type { HydratedCloudThesis, ResearchSyncStatus } from '../context/AuthContext.tsx';
import type { SyncedStockThesisInput } from '../lib/firebase.ts';
import {
  createEmptyThesisNote,
  hasThesisContent,
  loadThesisNotes,
  normalizeThesisTags,
  saveThesisNotes,
  type StockThesisNote,
  type ThesisNotesMap,
} from '../utils/researchThesis.ts';
import { buildNotesHubRows, computeNotesHubSummary } from '../utils/globalNotesHub.ts';

interface UseThesisNotesSyncOptions {
  userId: string | null;
  cloudThesisNotes: Record<string, HydratedCloudThesis>;
  cloudThesesLoaded: boolean;
  researchSyncStatus: ResearchSyncStatus;
  saveUserThesisInCloud: (note: SyncedStockThesisInput) => Promise<void>;
  deleteUserThesisInCloud: (ticker: string) => Promise<void>;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
}

export function useThesisNotesSync({
  userId,
  cloudThesisNotes,
  cloudThesesLoaded,
  researchSyncStatus,
  saveUserThesisInCloud,
  deleteUserThesisInCloud,
  cachedPeersByTicker,
}: UseThesisNotesSyncOptions) {
  const [thesisNotes, setThesisNotes] = useState<ThesisNotesMap>(() => loadThesisNotes());
  const appliedCloudThesisUidRef = useRef<string | null>(null);
  const thesisSaveTimersRef = useRef<Record<string, number>>({});

  // Merge per-user Firestore thesis notes once per signed-in session (and upload any local-only notes)
  useEffect(() => {
    if (!userId) {
      appliedCloudThesisUidRef.current = null;
      return;
    }
    if (!cloudThesesLoaded) return;
    if (appliedCloudThesisUidRef.current === userId) return;
    appliedCloudThesisUidRef.current = userId;

    const merged: ThesisNotesMap = { ...loadThesisNotes() };
    const localOnlyToPush: StockThesisNote[] = [];

    for (const [ticker, note] of Object.entries(cloudThesisNotes)) {
      merged[ticker] = {
        ticker: note.ticker,
        conviction: note.conviction,
        stance: note.stance,
        targetBuyPrice: note.targetBuyPrice,
        targetExitPrice: note.targetExitPrice,
        thesis: note.thesis,
        catalysts: note.catalysts,
        risks: note.risks,
        tags: normalizeThesisTags(note.tags),
        updatedAt: note.updatedAt,
      };
    }

    for (const [ticker, localNote] of Object.entries(merged)) {
      if (!cloudThesisNotes[ticker] && hasThesisContent(localNote)) {
        localOnlyToPush.push(localNote);
      }
    }

    setThesisNotes(merged);
    saveThesisNotes(merged);

    for (const note of localOnlyToPush.slice(0, 25)) {
      void saveUserThesisInCloud({
        ticker: note.ticker,
        conviction: note.conviction,
        stance: note.stance,
        targetBuyPrice: note.targetBuyPrice,
        targetExitPrice: note.targetExitPrice,
        thesis: note.thesis,
        catalysts: note.catalysts,
        risks: note.risks,
        tags: normalizeThesisTags(note.tags),
      });
    }
  }, [userId, cloudThesesLoaded, cloudThesisNotes, saveUserThesisInCloud]);

  useEffect(() => {
    const timers = thesisSaveTimersRef.current;
    return () => {
      for (const id of Object.values(timers)) {
        window.clearTimeout(id);
      }
    };
  }, []);

  const handleUpdateThesisNote = useCallback(
    (ticker: string, patch: Partial<StockThesisNote>) => {
      setThesisNotes((prev) => {
        const existing = prev[ticker] ?? createEmptyThesisNote(ticker);
        const updatedNote: StockThesisNote = {
          ...existing,
          ...patch,
          ticker,
          tags: patch.tags !== undefined
            ? normalizeThesisTags(patch.tags)
            : normalizeThesisTags(existing.tags),
          updatedAt: new Date().toISOString(),
        };
        const next: ThesisNotesMap = {
          ...prev,
          [ticker]: updatedNote,
        };
        saveThesisNotes(next);

        if (userId) {
          if (thesisSaveTimersRef.current[ticker]) {
            window.clearTimeout(thesisSaveTimersRef.current[ticker]);
          }
          thesisSaveTimersRef.current[ticker] = window.setTimeout(() => {
            void saveUserThesisInCloud({
              ticker: updatedNote.ticker,
              conviction: updatedNote.conviction,
              stance: updatedNote.stance,
              targetBuyPrice: updatedNote.targetBuyPrice,
              targetExitPrice: updatedNote.targetExitPrice,
              thesis: updatedNote.thesis,
              catalysts: updatedNote.catalysts,
              risks: updatedNote.risks,
              tags: normalizeThesisTags(updatedNote.tags),
            });
          }, 1200);
        }

        return next;
      });
    },
    [userId, saveUserThesisInCloud],
  );

  const handleClearThesisNote = useCallback(
    (ticker: string) => {
      setThesisNotes((prev) => {
        const next = { ...prev };
        delete next[ticker];
        saveThesisNotes(next);
        return next;
      });
      if (thesisSaveTimersRef.current[ticker]) {
        window.clearTimeout(thesisSaveTimersRef.current[ticker]);
        delete thesisSaveTimersRef.current[ticker];
      }
      if (userId) {
        void deleteUserThesisInCloud(ticker);
      }
    },
    [userId, deleteUserThesisInCloud],
  );

  const notesSummary = useMemo(
    () => computeNotesHubSummary(buildNotesHubRows(thesisNotes, cachedPeersByTicker)),
    [thesisNotes, cachedPeersByTicker],
  );

  const notesSyncStatus: ResearchSyncStatus = userId ? researchSyncStatus : 'local';

  return {
    thesisNotes,
    notesSummary,
    notesSyncStatus,
    handleUpdateThesisNote,
    handleClearThesisNote,
  };
}
