import type {
  GuidanceArchiveSnapshot,
  GuidanceBasis,
  GuidanceDriverReference,
  GuidanceOrigin,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
  ManagementGuidance,
} from '../../types/financial.ts';
import {
  GUIDANCE_SCHEMA_VERSION,
  GUIDANCE_STORAGE_KEY,
  LEGACY_GUIDANCE_STORAGE_KEYS,
  normalizeGuidanceRange,
  parseSpeakerAttribution,
  recomputeRevisionDirections,
} from './guidanceMeta.ts';
import { resolveGuidancePeriodDate } from './guidanceScoring.ts';

/**
 * Keeps top-level legacy `horizonLabel` and `targets` synchronized with the structured `entries`
 * so summary components and older payloads interoperate seamlessly.
 */
export function syncGuidanceSummaryFromEntries(
  guidance: ManagementGuidance,
): ManagementGuidance {
  const entries = (guidance.entries ?? []).map((entry) => {
    const normalizedRevs = (entry.revisions ?? []).map((rev) => {
      const parsedSpk = parseSpeakerAttribution(
        rev.speaker,
        rev.speakerName,
        rev.speakerDesignation,
      );
      return {
        ...rev,
        speaker: parsedSpk.display,
        ...(parsedSpk.speakerName ? { speakerName: parsedSpk.speakerName } : {}),
        ...(parsedSpk.speakerDesignation
          ? { speakerDesignation: parsedSpk.speakerDesignation }
          : {}),
        ...(rev.guidanceBasis ? { guidanceBasis: rev.guidanceBasis } : {}),
        ...(rev.derivationBasis?.trim()
          ? { derivationBasis: rev.derivationBasis.trim() }
          : {}),
      };
    });
    const orderedRevs = recomputeRevisionDirections(normalizedRevs);
    const latest = orderedRevs[orderedRevs.length - 1];
    const currentRange = latest
      ? normalizeGuidanceRange(
          latest.low,
          latest.high,
          latest.mid,
          latest.rawPhrase ?? entry.currentRange.rawPhrase,
        )
      : normalizeGuidanceRange(
          entry.currentRange.low,
          entry.currentRange.high,
          entry.currentRange.mid,
          entry.currentRange.rawPhrase,
        );
    const resolvedBasis: GuidanceBasis =
      entry.guidanceBasis ?? latest?.guidanceBasis ?? 'direct';
    const resolvedDerivation =
      entry.derivationBasis?.trim() || latest?.derivationBasis?.trim() || undefined;
    return {
      ...entry,
      periodEndDate:
        entry.periodEndDate || resolveGuidancePeriodDate(entry.periodLabel, entry.frequency),
      guidanceBasis: resolvedBasis,
      ...(resolvedDerivation ? { derivationBasis: resolvedDerivation } : {}),
      currentRange,
      revisions: orderedRevs,
    };
  });

  const normalizedDrivers = (guidance.drivers ?? []).map((drv) => {
    const parsedSpk = parseSpeakerAttribution(
      drv.speaker,
      drv.speakerName,
      drv.speakerDesignation,
    );
    return {
      ...drv,
      speaker: parsedSpk.display,
      ...(parsedSpk.speakerName ? { speakerName: parsedSpk.speakerName } : {}),
      ...(parsedSpk.speakerDesignation
        ? { speakerDesignation: parsedSpk.speakerDesignation }
        : {}),
    };
  });

  const forwardYearly = entries
    .filter((e) => !e.isHistorical && e.frequency === 'yearly')
    .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate));

  const nearestSales = forwardYearly.find((e) => e.metric === 'sales' && e.valueType === 'growth_pct');
  const nearestOpm = forwardYearly.find((e) => e.metric === 'opm');
  const nearestPat = forwardYearly.find((e) => e.metric === 'net_profit' && e.valueType === 'growth_pct');
  const nearestEps = forwardYearly.find((e) => e.metric === 'eps' && e.valueType === 'eps_inr');

  const uniqueHorizons = Array.from(new Set(forwardYearly.map((e) => e.periodLabel)));
  const horizonLabel =
    uniqueHorizons.length > 1
      ? `${uniqueHorizons[0]}–${uniqueHorizons[uniqueHorizons.length - 1]}`
      : uniqueHorizons[0] || guidance.horizonLabel || 'FY27E';

  return {
    ...guidance,
    horizonLabel,
    entries,
    drivers: normalizedDrivers,
    targets: {
      salesGrowthPct: nearestSales ? nearestSales.currentRange.mid : guidance.targets.salesGrowthPct,
      opmPct: nearestOpm ? nearestOpm.currentRange.mid : guidance.targets.opmPct,
      netProfitGrowthPct: nearestPat ? nearestPat.currentRange.mid : guidance.targets.netProfitGrowthPct,
      epsTarget: nearestEps ? nearestEps.currentRange.mid : guidance.targets.epsTarget,
    },
  };
}

/**
 * Normalizes any incoming ManagementGuidance object (including legacy v1 objects without entries/drivers)
 * into a clean v2 ManagementGuidance record.
 */
export function normalizeManagementGuidance(raw: ManagementGuidance): ManagementGuidance {
  const base: ManagementGuidance = {
    ticker: String(raw.ticker || '').toUpperCase().trim(),
    companyName: String(raw.companyName || raw.ticker || '').trim(),
    horizonLabel: String(raw.horizonLabel || 'FY27E').trim(),
    targets: {
      salesGrowthPct: raw.targets?.salesGrowthPct ?? null,
      opmPct: raw.targets?.opmPct ?? null,
      netProfitGrowthPct: raw.targets?.netProfitGrowthPct ?? null,
      epsTarget: raw.targets?.epsTarget ?? null,
    },
    entries: Array.isArray(raw.entries) ? raw.entries : [],
    drivers: Array.isArray(raw.drivers) ? raw.drivers : [],
    statements: Array.isArray(raw.statements) ? raw.statements : [],
    sources: Array.isArray(raw.sources) ? raw.sources : [],
    sourceSummary: String(raw.sourceSummary || 'Management commentary'),
    extractedAt: raw.extractedAt || new Date().toISOString(),
    isUserCustomized: Boolean(raw.isUserCustomized),
  };

  return syncGuidanceSummaryFromEntries(base);
}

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

  // 1) Merge entries by (metric, frequency, periodEndDate)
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

    // Merge revisions chronologically without duplicating same reportedDate+asOfQuarter+sourceType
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
        // Enrich existing snapshot with newly parsed structured fields if previously missing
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

  // 2) Merge drivers by normalized (driverName, sourceDate)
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

  // 3) Merge statements (deduped)
  const statements = Array.from(new Set([...next.statements, ...base.statements])).slice(0, 10);

  // 4) Merge sources (deduped by URL)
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

export interface GuidanceExportBundle {
  schemaVersion: number;
  exportedAt: string;
  guidanceByTicker: Record<string, ManagementGuidance>;
}

export function loadStoredGuidanceMap(): Record<string, ManagementGuidance> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(GUIDANCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      const { guidanceByTicker } = parseImportedGuidancePayload(parsed);
      return guidanceByTicker;
    }
    // Seamless one-time migration from legacy storage keys (peerpace:guidance:v2 -> peerlens:guidance:v2)
    for (const legacyKey of LEGACY_GUIDANCE_STORAGE_KEYS) {
      const legacyRaw = window.localStorage.getItem(legacyKey);
      if (!legacyRaw) continue;
      const legacyParsed = JSON.parse(legacyRaw) as unknown;
      const { guidanceByTicker } = parseImportedGuidancePayload(legacyParsed);
      saveStoredGuidanceMap(guidanceByTicker);
      return guidanceByTicker;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveStoredGuidanceMap(
  guidanceByTicker: Record<string, ManagementGuidance>,
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const bundle: GuidanceExportBundle = {
      schemaVersion: GUIDANCE_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      guidanceByTicker,
    };
    window.localStorage.setItem(GUIDANCE_STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function createGuidanceExportJson(
  guidanceByTicker: Record<string, ManagementGuidance>,
): string {
  const bundle: GuidanceExportBundle = {
    schemaVersion: GUIDANCE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    guidanceByTicker,
  };
  return JSON.stringify(bundle, null, 2);
}

/**
 * Validates and parses an imported JSON payload (either a GuidanceExportBundle or a direct
 * Record<ticker, ManagementGuidance> map). Throws a clear user-facing error on invalid JSON.
 */
export function parseImportedGuidancePayload(input: unknown): {
  guidanceByTicker: Record<string, ManagementGuidance>;
  importedCount: number;
} {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid JSON structure: expected an EquityPeerPace guidance backup object.');
  }

  const obj = input as Record<string, unknown>;
  const candidateMap =
    obj.guidanceByTicker && typeof obj.guidanceByTicker === 'object' && !Array.isArray(obj.guidanceByTicker)
      ? (obj.guidanceByTicker as Record<string, unknown>)
      : obj;

  const result: Record<string, ManagementGuidance> = {};
  let importedCount = 0;

  for (const [rawKey, value] of Object.entries(candidateMap)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const item = value as Partial<ManagementGuidance>;
    const ticker = String(item.ticker || rawKey).toUpperCase().trim();
    if (!/^[A-Z0-9&-]{1,20}$/.test(ticker)) continue;
    if (!item.targets && !Array.isArray(item.entries) && !Array.isArray(item.drivers)) continue;

    result[ticker] = normalizeManagementGuidance({
      ...(item as ManagementGuidance),
      ticker,
    });
    importedCount++;
  }

  if (importedCount === 0) {
    throw new Error('No valid company guidance records were found in the imported JSON.');
  }

  return { guidanceByTicker: result, importedCount };
}
