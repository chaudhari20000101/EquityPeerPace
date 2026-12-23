import type {
  GuidanceArchiveSnapshot,
  GuidanceDriverReference,
  GuidanceOrigin,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
  ManagementGuidance,
} from '../../types/financial.ts';
import {
  normalizeGuidanceRange,
  recomputeRevisionDirections,
} from './guidanceMeta.ts';
import {
  normalizeManagementGuidance,
  syncGuidanceSummaryFromEntries,
} from './guidanceStorage.ts';

/**
 * Non-destructively merges incoming guidance (from AI re-scan or external LLM import)
 * into an existing ManagementGuidance record so prior manual entries, revision trails,
 * and derivation notes are preserved rather than wiped out.
 */
export function mergeManagementGuidance(
  existing: ManagementGuidance | undefined,
  incoming: ManagementGuidance,
): ManagementGuidance {
  if (!existing) {
    return normalizeManagementGuidance(incoming);
  }

  const base = normalizeManagementGuidance(existing);
  const next = normalizeManagementGuidance(incoming);

  const entryKey = (e: GuidancePeriodEntry) =>
    `${e.metric}::${e.frequency}::${e.periodEndDate}`;
  const revKey = (r: GuidanceRevisionSnapshot) =>
    `${r.reportedDate}::${r.asOfQuarter.toLowerCase().trim()}::${r.sourceType}`;

  const mergedEntryMap = new Map<string, GuidancePeriodEntry>();
  for (const e of base.entries) {
    mergedEntryMap.set(entryKey(e), {
      ...e,
      revisions: [...e.revisions],
      derivedFromDriverIds: [...e.derivedFromDriverIds],
    });
  }

  for (const inc of next.entries) {
    const key = entryKey(inc);
    const prev = mergedEntryMap.get(key);
    if (!prev) {
      mergedEntryMap.set(key, inc);
      continue;
    }

    const revMap = new Map<string, GuidanceRevisionSnapshot>();
    for (const r of prev.revisions) {
      revMap.set(revKey(r), r);
    }
    for (const r of inc.revisions) {
      const rk = revKey(r);
      const existingRev = revMap.get(rk);
      if (!existingRev) {
        revMap.set(rk, r);
      } else {
        revMap.set(rk, {
          ...existingRev,
          ...r,
          id: existingRev.id,
          derivationBasis: r.derivationBasis || existingRev.derivationBasis,
          speakerName: r.speakerName || existingRev.speakerName,
          speakerDesignation: r.speakerDesignation || existingRev.speakerDesignation,
        });
      }
    }

    const mergedRevs = recomputeRevisionDirections(Array.from(revMap.values()));
    const latest = mergedRevs[mergedRevs.length - 1];
    const mergedDriverIds = Array.from(
      new Set([...prev.derivedFromDriverIds, ...inc.derivedFromDriverIds]),
    );

    mergedEntryMap.set(key, {
      ...prev,
      periodLabel: inc.periodLabel || prev.periodLabel,
      valueType: inc.valueType || prev.valueType,
      isHistorical: prev.isHistorical || inc.isHistorical,
      guidanceBasis:
        inc.guidanceBasis === 'direct' || prev.guidanceBasis === 'direct'
          ? inc.guidanceBasis ?? prev.guidanceBasis ?? 'direct'
          : 'estimated',
      derivationBasis: inc.derivationBasis || prev.derivationBasis,
      currentRange: latest
        ? normalizeGuidanceRange(
            latest.low,
            latest.high,
            latest.mid,
            latest.rawPhrase ?? inc.currentRange.rawPhrase ?? prev.currentRange.rawPhrase,
          )
        : inc.currentRange,
      derivedFromDriverIds: mergedDriverIds,
      revisions: mergedRevs,
    });
  }

  const drvKey = (d: GuidanceDriverReference) =>
    `${d.driverName.toLowerCase().trim()}::${d.sourceDate}`;
  const driverMap = new Map<string, GuidanceDriverReference>();
  for (const d of base.drivers) {
    driverMap.set(drvKey(d), d);
  }
  for (const d of next.drivers) {
    const dk = drvKey(d);
    if (!driverMap.has(dk)) {
      driverMap.set(dk, d);
    }
  }

  const statements = Array.from(new Set([...next.statements, ...base.statements])).slice(0, 10);

  const seenUrls = new Set<string>();
  const sources = [...next.sources, ...base.sources].filter((s) => {
    if (!s.url || seenUrls.has(s.url)) return false;
    seenUrls.add(s.url);
    return true;
  }).slice(0, 14);

  return normalizeManagementGuidance({
    ...base,
    companyName: next.companyName || base.companyName,
    sourceSummary: next.sourceSummary || base.sourceSummary,
    extractedAt: next.extractedAt || new Date().toISOString(),
    isUserCustomized: Boolean(base.isUserCustomized || next.isUserCustomized),
    entries: Array.from(mergedEntryMap.values()),
    drivers: Array.from(driverMap.values()),
    statements,
    sources,
  });
}

function resolveGuidanceOrigin(
  origin: GuidanceOrigin | undefined,
  fallback: GuidanceOrigin,
): GuidanceOrigin {
  if (origin === 'ai_web' || origin === 'manual' || origin === 'document') {
    return origin;
  }
  return fallback;
}

/**
 * Replaces only prior AI web-fetched guidance (`origin === 'ai_web'`), while preserving
 * all `manual` and `document` entries/drivers intact. Also returns the replaced prior AI
 * snapshot so the database can archive it before overwriting.
 */
export function replaceAiGuidancePreservingManual(
  existing: ManagementGuidance | null | undefined,
  incomingAi: ManagementGuidance,
  nowIso = new Date().toISOString(),
): {
  merged: ManagementGuidance;
  archivedAiSnapshot: GuidanceArchiveSnapshot | null;
} {
  const normalizedIncoming = normalizeManagementGuidance(incomingAi);
  const incomingEntries: GuidancePeriodEntry[] = normalizedIncoming.entries.map((entry) => ({
    ...entry,
    origin: 'ai_web',
  }));
  const incomingDrivers: GuidanceDriverReference[] = normalizedIncoming.drivers.map((driver) => ({
    ...driver,
    origin: 'ai_web',
  }));

  if (!existing) {
    return {
      merged: syncGuidanceSummaryFromEntries({
        ...normalizedIncoming,
        entries: incomingEntries,
        drivers: incomingDrivers,
        aiFetchedAt: normalizedIncoming.extractedAt || nowIso,
        extractedAt: normalizedIncoming.extractedAt || nowIso,
        isUserCustomized: false,
      }),
      archivedAiSnapshot: null,
    };
  }

  const normalizedExisting = normalizeManagementGuidance(existing);
  const defaultExistingOrigin: GuidanceOrigin = normalizedExisting.isUserCustomized
    ? 'manual'
    : 'ai_web';

  const priorAiEntries: GuidancePeriodEntry[] = [];
  const preservedManualEntries: GuidancePeriodEntry[] = [];
  for (const entry of normalizedExisting.entries) {
    const origin = resolveGuidanceOrigin(entry.origin, defaultExistingOrigin);
    if (origin === 'manual' || origin === 'document') {
      preservedManualEntries.push({ ...entry, origin });
    } else {
      priorAiEntries.push({ ...entry, origin: 'ai_web' });
    }
  }

  const priorAiDrivers: GuidanceDriverReference[] = [];
  const preservedManualDrivers: GuidanceDriverReference[] = [];
  for (const driver of normalizedExisting.drivers) {
    const origin = resolveGuidanceOrigin(driver.origin, defaultExistingOrigin);
    if (origin === 'manual' || origin === 'document') {
      preservedManualDrivers.push({ ...driver, origin });
    } else {
      priorAiDrivers.push({ ...driver, origin: 'ai_web' });
    }
  }

  const hasPriorAiContent =
    priorAiEntries.length > 0 ||
    priorAiDrivers.length > 0 ||
    normalizedExisting.statements.length > 0 ||
    normalizedExisting.sources.length > 0;

  const archivedAiSnapshot: GuidanceArchiveSnapshot | null = hasPriorAiContent
    ? {
        id: `gsnap-${normalizedExisting.ticker}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ticker: normalizedExisting.ticker,
        aiFetchedAt: normalizedExisting.aiFetchedAt ?? normalizedExisting.extractedAt ?? null,
        archivedAt: nowIso,
        entryCount: priorAiEntries.length,
        reason: 'pre_refetch_archive',
        horizonLabel: normalizedExisting.horizonLabel,
        sourceSummary: normalizedExisting.sourceSummary,
        entries: priorAiEntries,
        drivers: priorAiDrivers,
        statements: normalizedExisting.statements,
        sources: normalizedExisting.sources,
      }
    : null;

  const merged = syncGuidanceSummaryFromEntries({
    ...normalizedIncoming,
    ticker: normalizedExisting.ticker || normalizedIncoming.ticker,
    companyName: normalizedIncoming.companyName || normalizedExisting.companyName,
    entries: [...incomingEntries, ...preservedManualEntries],
    drivers: [...incomingDrivers, ...preservedManualDrivers],
    aiFetchedAt: normalizedIncoming.extractedAt || nowIso,
    extractedAt: normalizedIncoming.extractedAt || nowIso,
    isUserCustomized: preservedManualEntries.length > 0 || preservedManualDrivers.length > 0,
  });

  return { merged, archivedAiSnapshot };
}

/**
 * Restores an archived AI guidance snapshot while keeping all current manual and document entries.
 */
export function restoreAiGuidanceSnapshot(
  current: ManagementGuidance | null | undefined,
  snapshot: GuidanceArchiveSnapshot,
  nowIso = new Date().toISOString(),
): ManagementGuidance {
  const restoredAsAi: ManagementGuidance = {
    ticker: snapshot.ticker,
    companyName: current?.companyName || snapshot.ticker,
    horizonLabel: snapshot.horizonLabel || current?.horizonLabel || 'FY27E',
    targets: {
      salesGrowthPct: null,
      opmPct: null,
      netProfitGrowthPct: null,
      epsTarget: null,
    },
    entries: snapshot.entries.map((e) => ({ ...e, origin: 'ai_web' as const })),
    drivers: snapshot.drivers.map((d) => ({ ...d, origin: 'ai_web' as const })),
    statements: snapshot.statements ?? [],
    sources: snapshot.sources ?? [],
    sourceSummary: snapshot.sourceSummary || current?.sourceSummary || 'Restored AI guidance snapshot',
    extractedAt: snapshot.aiFetchedAt || nowIso,
    aiFetchedAt: snapshot.aiFetchedAt || nowIso,
  };

  return replaceAiGuidancePreservingManual(current, restoredAsAi, nowIso).merged;
}
