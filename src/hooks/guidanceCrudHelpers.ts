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
  normalizeGuidanceRange,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from '../utils/guidance.ts';
import { isHistoricalPeriodForPeer } from '../utils/appWorkspaceHelpers.ts';

export const EMPTY_GUIDANCE_TARGETS = {
  salesGrowthPct: null,
  opmPct: null,
  netProfitGrowthPct: null,
  epsTarget: null,
} as const;

export function buildGuidanceId(prefix: 'rev' | 'entry' | 'drv', nowMs = Date.now()): string {
  return `${prefix}-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;
}

export function buildManualGuidanceEntry(
  peer: CompanyPeerData,
  input: NewGuidanceEntryInput,
  nowMs = Date.now(),
): GuidancePeriodEntry {
  const periodEndDate = resolveGuidancePeriodDate(input.periodLabel, input.frequency);
  const isHistorical = isHistoricalPeriodForPeer(
    peer,
    input.metric,
    periodEndDate,
    input.frequency,
  );
  const range = normalizeGuidanceRange(input.low, input.high, input.mid, input.rawPhrase);

  const initialSnapshot: GuidanceRevisionSnapshot = {
    id: buildGuidanceId('rev', nowMs),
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

  return {
    id: buildGuidanceId('entry', nowMs),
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
}

export function appendRevisionToEntry(
  entry: GuidancePeriodEntry,
  snapshotInput: Omit<GuidanceRevisionSnapshot, 'id' | 'direction'>,
  nowMs = Date.now(),
): GuidancePeriodEntry {
  const newSnap: GuidanceRevisionSnapshot = {
    ...snapshotInput,
    id: buildGuidanceId('rev', nowMs),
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
    origin: entry.origin === 'document' ? 'document' : 'manual',
  };
}

export function buildManualGuidanceDriver(
  input: NewGuidanceDriverInput,
  nowMs = Date.now(),
): GuidanceDriverReference {
  return {
    id: buildGuidanceId('drv', nowMs),
    ...input,
    origin: 'manual',
  };
}

export function tagIncomingDocumentGuidance(incoming: ManagementGuidance): ManagementGuidance {
  return {
    ...incoming,
    entries: incoming.entries.map((e) => ({ ...e, origin: e.origin ?? 'document' })),
    drivers: incoming.drivers.map((d) => ({ ...d, origin: d.origin ?? 'document' })),
  };
}

export function downloadGuidanceJsonFile(jsonText: string, dateIso = new Date().toISOString()): void {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `equitypeerpace-guidance-${dateIso.slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
