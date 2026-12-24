import type { Dispatch, SetStateAction } from 'react';
import type {
  CompanyPeerData,
  GuidanceRevisionSnapshot,
  ManagementGuidance,
} from '../types/financial.ts';
import type {
  NewGuidanceDriverInput,
  NewGuidanceEntryInput,
} from '../components/GuidanceSection.tsx';
import {
  createGuidanceExportJson,
  mergeManagementGuidance,
  syncGuidanceSummaryFromEntries,
} from '../utils/guidance.ts';
import {
  parseExternalLlmGuidanceText,
  type ParsedExternalGuidanceResult,
} from '../utils/guidancePrompt.ts';
import {
  EMPTY_GUIDANCE_TARGETS,
  appendRevisionToEntry,
  buildManualGuidanceDriver,
  buildManualGuidanceEntry,
  downloadGuidanceJsonFile,
  tagIncomingDocumentGuidance,
} from './guidanceCrudHelpers.ts';

interface UseGuidanceCrudHandlersParams {
  peers: CompanyPeerData[];
  focalTicker: string | null;
  guidanceByTicker: Record<string, ManagementGuidance>;
  activeTrailSelection: { ticker: string; entryId: string } | null;
  setActiveTrailSelection: Dispatch<SetStateAction<{ ticker: string; entryId: string } | null>>;
  setGuidanceByTicker: Dispatch<SetStateAction<Record<string, ManagementGuidance>>>;
  setGuidanceErrors: Dispatch<SetStateAction<Record<string, string>>>;
  setExternalImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'error'; message: string } | null>
  >;
  persistGuidanceToServer: (ticker: string, guidance: ManagementGuidance) => void;
  handleFocusPeer: (ticker: string) => void;
}

export function useGuidanceCrudHandlers({
  peers,
  focalTicker,
  guidanceByTicker,
  activeTrailSelection,
  setActiveTrailSelection,
  setGuidanceByTicker,
  setGuidanceErrors,
  setExternalImportNotice,
  persistGuidanceToServer,
  handleFocusPeer,
}: UseGuidanceCrudHandlersParams) {
  const handleAddGuidanceEntry = (
    peer: CompanyPeerData,
    input: NewGuidanceEntryInput,
  ) => {
    const newEntry = buildManualGuidanceEntry(peer, input);

    setGuidanceByTicker((prev) => {
      const existing = prev[peer.ticker];
      const base: ManagementGuidance = existing
        ? {
            ...existing,
            entries: [...existing.entries, newEntry],
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          }
        : {
            ticker: peer.ticker,
            companyName: peer.companyName,
            horizonLabel: input.periodLabel,
            targets: { ...EMPTY_GUIDANCE_TARGETS },
            entries: [newEntry],
            drivers: [],
            statements: [],
            sources: [],
            sourceSummary: `${input.asOfQuarter} · ${input.sourceTitle}`,
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          };

      const synced = syncGuidanceSummaryFromEntries(base);
      persistGuidanceToServer(peer.ticker, synced);
      return { ...prev, [peer.ticker]: synced };
    });
  };

  const handleAppendRevision = (
    ticker: string,
    entryId: string,
    snapshotInput: Omit<GuidanceRevisionSnapshot, 'id' | 'direction'>,
  ) => {
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const updatedEntries = existing.entries.map((entry) =>
        entry.id === entryId ? appendRevisionToEntry(entry, snapshotInput) : entry,
      );

      const synced = syncGuidanceSummaryFromEntries({
        ...existing,
        entries: updatedEntries,
        extractedAt: new Date().toISOString(),
        isUserCustomized: true,
      });
      persistGuidanceToServer(ticker, synced);
      return { ...prev, [ticker]: synced };
    });
  };

  const handleDeleteGuidanceEntry = (ticker: string, entryId: string) => {
    if (activeTrailSelection?.ticker === ticker && activeTrailSelection?.entryId === entryId) {
      setActiveTrailSelection(null);
    }
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const remaining = existing.entries.filter((e) => e.id !== entryId);
      const nextGuidance = syncGuidanceSummaryFromEntries({
        ...existing,
        entries: remaining,
        ...(remaining.length === 0 ? { targets: { ...EMPTY_GUIDANCE_TARGETS } } : {}),
      });

      persistGuidanceToServer(ticker, nextGuidance);
      return { ...prev, [ticker]: nextGuidance };
    });
  };

  const handleAddGuidanceDriver = (
    peer: CompanyPeerData,
    input: NewGuidanceDriverInput,
  ) => {
    const newDriver = buildManualGuidanceDriver(input);

    setGuidanceByTicker((prev) => {
      const existing = prev[peer.ticker];
      const base: ManagementGuidance = existing
        ? {
            ...existing,
            drivers: [...existing.drivers, newDriver],
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          }
        : {
            ticker: peer.ticker,
            companyName: peer.companyName,
            horizonLabel: 'FY27E',
            targets: { ...EMPTY_GUIDANCE_TARGETS },
            entries: [],
            drivers: [newDriver],
            statements: [],
            sources: [],
            sourceSummary: `${input.sourceTitle} (${input.sourceDate})`,
            extractedAt: new Date().toISOString(),
            isUserCustomized: true,
          };

      const synced = syncGuidanceSummaryFromEntries(base);
      persistGuidanceToServer(peer.ticker, synced);
      return { ...prev, [peer.ticker]: synced };
    });
  };

  const handleDeleteGuidanceDriver = (ticker: string, driverId: string) => {
    setGuidanceByTicker((prev) => {
      const existing = prev[ticker];
      if (!existing) return prev;

      const nextDrivers = existing.drivers.filter((d) => d.id !== driverId);
      const nextEntries = existing.entries.map((entry) => ({
        ...entry,
        derivedFromDriverIds: entry.derivedFromDriverIds.filter((id) => id !== driverId),
      }));

      const synced = syncGuidanceSummaryFromEntries({
        ...existing,
        drivers: nextDrivers,
        entries: nextEntries,
      });
      persistGuidanceToServer(ticker, synced);
      return { ...prev, [ticker]: synced };
    });
  };

  const handleExportGuidanceJson = () => {
    downloadGuidanceJsonFile(createGuidanceExportJson(guidanceByTicker));
  };

  const applyParsedGuidanceImport = (result: ParsedExternalGuidanceResult) => {
    setGuidanceByTicker((prev) => {
      const next = { ...prev };
      for (const [ticker, incoming] of Object.entries(result.guidanceByTicker)) {
        const merged = mergeManagementGuidance(
          prev[ticker],
          tagIncomingDocumentGuidance(incoming),
        );
        next[ticker] = merged;
        persistGuidanceToServer(ticker, merged);
      }
      return next;
    });
    setGuidanceErrors((prev) => {
      const next = { ...prev };
      for (const ticker of Object.keys(result.guidanceByTicker)) {
        delete next[ticker];
      }
      return next;
    });
    const firstMatched = Object.keys(result.guidanceByTicker).find((t) =>
      peers.some((p) => p.ticker === t),
    );
    if (firstMatched) {
      handleFocusPeer(firstMatched);
    }
  };

  const handleImportGuidanceJson = (rawJsonText: string): { importedCount: number } => {
    const result = parseExternalLlmGuidanceText(rawJsonText, {
      fallbackTicker: focalTicker ?? peers[0]?.ticker,
      peers,
    });
    applyParsedGuidanceImport(result);
    return { importedCount: result.importedCount };
  };

  const handleConfirmExternalLlmImport = (result: ParsedExternalGuidanceResult) => {
    applyParsedGuidanceImport(result);
    const tickerList = result.summaries.map((s) => s.ticker).join(', ');
    setExternalImportNotice({
      kind: 'success',
      message: `Imported guidance for ${result.importedCount} ${
        result.importedCount === 1 ? 'stock' : 'stocks'
      } (${tickerList}) into shared database (protected as document entries on AI refetch).`,
    });
  };

  return {
    handleAddGuidanceEntry,
    handleAppendRevision,
    handleDeleteGuidanceEntry,
    handleAddGuidanceDriver,
    handleDeleteGuidanceDriver,
    handleExportGuidanceJson,
    handleImportGuidanceJson,
    handleConfirmExternalLlmImport,
  };
}
