import type { Dispatch, SetStateAction } from 'react';
import type {
  CompanyPeerData,
  GuidanceDriverReference,
  GuidancePeriodEntry,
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
  normalizeGuidanceRange,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
  syncGuidanceSummaryFromEntries,
} from '../utils/guidance.ts';
import {
  parseExternalLlmGuidanceText,
  type ParsedExternalGuidanceResult,
} from '../utils/guidancePrompt.ts';
import { isHistoricalPeriodForPeer } from '../utils/appWorkspaceHelpers.ts';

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
    const periodEndDate = resolveGuidancePeriodDate(input.periodLabel, input.frequency);
    const isHistorical = isHistoricalPeriodForPeer(
      peer,
      input.metric,
      periodEndDate,
      input.frequency,
    );
    const range = normalizeGuidanceRange(input.low, input.high, input.mid, input.rawPhrase);

    const initialSnapshot: GuidanceRevisionSnapshot = {
      id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      asOfQuarter: input.asOfQuarter,
      reportedDate: input.reportedDate,
      low: range.low,
      mid: range.mid,
      high: range.high,
      ...(range.rawPhrase ? { rawPhrase: range.rawPhrase } : {}),
      direction: 'initial',
      guidanceBasis: input.guidanceBasis,
      ...(input.derivationBasis ? { derivationBasis: input.derivationBasis } : {}),
      speaker: input.speaker,
      ...(input.speakerName ? { speakerName: input.speakerName } : {}),
      ...(input.speakerDesignation ? { speakerDesignation: input.speakerDesignation } : {}),
      sourceType: input.sourceType,
      sourceTitle: input.sourceTitle,
      ...(input.sourceUrl ? { sourceUrl: input.sourceUrl } : {}),
      quote: input.quote,
    };

    const newEntry: GuidancePeriodEntry = {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      metric: input.metric,
      frequency: input.frequency,
      periodLabel: input.periodLabel,
      periodEndDate,
      valueType: input.valueType,
      currentRange: range,
      isHistorical,
      guidanceBasis: input.guidanceBasis,
      ...(input.derivationBasis ? { derivationBasis: input.derivationBasis } : {}),
      derivedFromDriverIds: input.derivedFromDriverIds,
      revisions: [initialSnapshot],
      origin: 'manual',
    };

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
            targets: {
              salesGrowthPct: null,
              opmPct: null,
              netProfitGrowthPct: null,
              epsTarget: null,
            },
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
      return {
        ...prev,
        [peer.ticker]: synced,
      };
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

      const updatedEntries = existing.entries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const newSnap: GuidanceRevisionSnapshot = {
          ...snapshotInput,
          id: `rev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          direction: 'initial',
        };
        const ordered = recomputeRevisionDirections([...entry.revisions, newSnap]);
        const latest = ordered[ordered.length - 1];
        const nextBasis = latest.guidanceBasis ?? entry.guidanceBasis ?? 'direct';
        const nextDerivation = latest.derivationBasis || entry.derivationBasis;
        return {
          ...entry,
          guidanceBasis: nextBasis,
          ...(nextDerivation ? { derivationBasis: nextDerivation } : {}),
          currentRange: normalizeGuidanceRange(
            latest.low,
            latest.high,
            latest.mid,
            latest.rawPhrase ?? entry.currentRange.rawPhrase,
          ),
          revisions: ordered,
          origin: entry.origin === 'document' ? ('document' as const) : ('manual' as const),
        };
      });

      const synced = syncGuidanceSummaryFromEntries({
        ...existing,
        entries: updatedEntries,
        extractedAt: new Date().toISOString(),
        isUserCustomized: true,
      });
      persistGuidanceToServer(ticker, synced);
      return {
        ...prev,
        [ticker]: synced,
      };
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
        ...(remaining.length === 0
          ? {
              targets: {
                salesGrowthPct: null,
                opmPct: null,
                netProfitGrowthPct: null,
                epsTarget: null,
              },
            }
          : {}),
      });

      persistGuidanceToServer(ticker, nextGuidance);
      return { ...prev, [ticker]: nextGuidance };
    });
  };

  const handleAddGuidanceDriver = (
    peer: CompanyPeerData,
    input: NewGuidanceDriverInput,
  ) => {
    const newDriver: GuidanceDriverReference = {
      id: `drv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...input,
      origin: 'manual',
    };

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
            targets: {
              salesGrowthPct: null,
              opmPct: null,
              netProfitGrowthPct: null,
              epsTarget: null,
            },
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
      return {
        ...prev,
        [peer.ticker]: synced,
      };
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
      return {
        ...prev,
        [ticker]: synced,
      };
    });
  };

  const handleExportGuidanceJson = () => {
    const jsonText = createGuidanceExportJson(guidanceByTicker);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `equitypeerpace-guidance-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const applyParsedGuidanceImport = (result: ParsedExternalGuidanceResult) => {
    setGuidanceByTicker((prev) => {
      const next = { ...prev };
      for (const [ticker, incoming] of Object.entries(result.guidanceByTicker)) {
        const taggedIncoming: ManagementGuidance = {
          ...incoming,
          entries: incoming.entries.map((e) => ({ ...e, origin: e.origin ?? 'document' })),
          drivers: incoming.drivers.map((d) => ({ ...d, origin: d.origin ?? 'document' })),
        };
        const merged = mergeManagementGuidance(prev[ticker], taggedIncoming);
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
    const tickersImported = Object.keys(result.guidanceByTicker);
    const firstMatched = tickersImported.find((t) => peers.some((p) => p.ticker === t));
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
