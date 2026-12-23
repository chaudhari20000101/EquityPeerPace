import type {
  GuidanceBasis,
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

export {
  mergeManagementGuidance,
  replaceAiGuidancePreservingManual,
  restoreAiGuidanceSnapshot,
} from './guidanceMerge.ts';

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
