import type {
  CompanyPeerData,
  GuidanceBasis,
  GuidanceDriverReference,
  GuidanceFrequency,
  GuidancePeriodEntry,
} from '../../types/financial.ts';
import {
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  parseQualitativeGuidancePhrase,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from '../guidance.ts';
import {
  coerceFrequency,
  coerceGuidanceBasis,
  coerceMetric,
  coerceValueType,
  inferIsHistorical,
  toFiniteNumberOrNull,
} from './promptCoercers.ts';
import {
  resolveSourceRefFromMap,
  type NormalizedSourceRef,
} from './promptJsonExtract.ts';
import {
  buildFallbackEntryRevision,
  normalizeGuidanceRevisions,
} from './promptRevisionNormalizer.ts';

export function normalizeGuidanceEntries(params: {
  rawEntries: unknown;
  resolvedTicker: string;
  matchedPeer: CompanyPeerData | undefined;
  drivers: GuidanceDriverReference[];
  sourceById: Map<string, NormalizedSourceRef>;
  defaultSourceUrl: string | undefined;
  sourceSummary: string;
  todayIso: string;
  warnings: string[];
}): {
  entries: GuidancePeriodEntry[];
  verifiedCitationCount: number;
  unverifiedCitationCount: number;
  analystSourceCount: number;
} {
  const {
    rawEntries,
    resolvedTicker,
    matchedPeer,
    drivers,
    sourceById,
    defaultSourceUrl,
    sourceSummary,
    todayIso,
    warnings,
  } = params;

  const items = Array.isArray(rawEntries) ? rawEntries : [];
  const entries: GuidancePeriodEntry[] = [];
  let verifiedCitationCount = 0;
  let unverifiedCitationCount = 0;
  let analystSourceCount = 0;

  items.forEach((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object') return;
    const item = rawItem as Record<string, unknown>;
    const metric = coerceMetric(item.metric);
    const rawPeriodLabel = String(item.periodLabel ?? item.period ?? '').trim();
    if (!metric || !rawPeriodLabel) {
      warnings.push(`${resolvedTicker}: skipped entry #${idx + 1} (missing valid metric or period).`);
      return;
    }

    const entrySourceRef = resolveSourceRefFromMap(item, sourceById);

    // Half-year labels (H1 FYxx / H2 FYxx) map directly onto ending quarter as estimated quarterly entry
    const halfYear = normalizeHalfYearPeriodLabel(rawPeriodLabel);
    const periodLabel = halfYear ? halfYear.normalizedLabel : rawPeriodLabel;
    const frequency: GuidanceFrequency = halfYear
      ? 'quarterly'
      : coerceFrequency(item.frequency, periodLabel);
    const valueType = coerceValueType(item.valueType, metric);
    const periodEndDate = halfYear
      ? halfYear.periodEndDate
      : typeof item.periodEndDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.periodEndDate.trim())
        ? item.periodEndDate.trim()
        : resolveGuidancePeriodDate(periodLabel, frequency);

    const rawDerivation =
      typeof item.derivationBasis === 'string' && item.derivationBasis.trim()
        ? item.derivationBasis.trim().slice(0, 400)
        : undefined;
    const entryDerivationBasis =
      rawDerivation ??
      (halfYear
        ? `Estimated for ending quarter (${halfYear.normalizedLabel}) from ${halfYear.halfLabel} guidance.`
        : undefined);
    const entryGuidanceBasis: GuidanceBasis = halfYear
      ? 'estimated'
      : coerceGuidanceBasis(item.guidanceBasis ?? item.basis, entryDerivationBasis);

    const nestedRange =
      item.currentRange && typeof item.currentRange === 'object'
        ? (item.currentRange as Record<string, unknown>)
        : null;

    const rawPhraseCandidate =
      (typeof nestedRange?.rawPhrase === 'string' && nestedRange.rawPhrase.trim()) ||
      (typeof item.rawPhrase === 'string' && item.rawPhrase.trim()) ||
      undefined;
    const rawPhrase = rawPhraseCandidate ? rawPhraseCandidate.slice(0, 120) : undefined;

    let low = toFiniteNumberOrNull(nestedRange?.low ?? item.low ?? item.value);
    let mid = toFiniteNumberOrNull(nestedRange?.mid ?? item.mid);
    let high = toFiniteNumberOrNull(nestedRange?.high ?? item.high);

    if (low === null && high === null && mid === null && rawPhrase) {
      const parsedPhrase = parseQualitativeGuidancePhrase(rawPhrase);
      if (parsedPhrase) {
        low = parsedPhrase.low;
        mid = parsedPhrase.mid;
        high = parsedPhrase.high;
      }
    }

    const revResult = normalizeGuidanceRevisions({
      rawRevs: Array.isArray(item.revisions) ? item.revisions : [],
      item,
      resolvedTicker,
      entryIdx: idx,
      metric,
      periodLabel,
      rawPhrase,
      entrySourceRef,
      entryGuidanceBasis,
      entryDerivationBasis,
      sourceById,
      defaultSourceUrl,
      sourceSummary,
      todayIso,
    });
    const sanitizedRevs = revResult.sanitizedRevs;
    verifiedCitationCount += revResult.verifiedCitationCount;
    unverifiedCitationCount += revResult.unverifiedCitationCount;
    analystSourceCount += revResult.analystSourceCount;

    if (low === null && high === null && mid !== null) {
      low = mid;
      high = mid;
    } else if (low !== null && high === null) {
      high = mid ?? low;
    } else if (high !== null && low === null) {
      low = mid ?? high;
    }

    if ((low === null || high === null) && sanitizedRevs.length > 0) {
      const latestRev = recomputeRevisionDirections(sanitizedRevs).slice(-1)[0];
      low = latestRev.low;
      mid = latestRev.mid;
      high = latestRev.high;
    }

    if (low === null || high === null) {
      warnings.push(
        `${resolvedTicker}: skipped "${periodLabel}" (${metric}) because no numeric or qualitative range was found.`,
      );
      return;
    }

    const currentRange = normalizeGuidanceRange(low, high, mid, rawPhrase);

    if (sanitizedRevs.length === 0) {
      const fallback = buildFallbackEntryRevision({
        item,
        resolvedTicker,
        entryIdx: idx,
        periodLabel,
        currentRange,
        entrySourceRef,
        entryGuidanceBasis,
        entryDerivationBasis,
        defaultSourceUrl,
        sourceSummary,
        todayIso,
      });
      verifiedCitationCount += fallback.verifiedCitationDelta;
      unverifiedCitationCount += fallback.unverifiedCitationDelta;
      analystSourceCount += fallback.analystSourceDelta;
      sanitizedRevs.push(fallback.revision);
    }

    const rawLinkedIds = Array.isArray(item.derivedFromDriverIds)
      ? item.derivedFromDriverIds.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    const validDriverIds = new Set(drivers.map((d) => d.id));
    const derivedFromDriverIds =
      rawLinkedIds.length > 0
        ? rawLinkedIds.filter((id) => validDriverIds.has(id))
        : drivers.filter((d) => d.targetMetrics.includes(metric)).map((d) => d.id);

    const isHistorical =
      typeof item.isHistorical === 'boolean'
        ? item.isHistorical
        : inferIsHistorical(matchedPeer, metric, periodEndDate, frequency);

    const entryId =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim()
        : `entry-ext-${resolvedTicker}-${metric}-${frequency}-${periodLabel
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')}-${idx}`;

    entries.push({
      id: entryId,
      metric,
      frequency,
      periodLabel: periodLabel.slice(0, 28),
      periodEndDate,
      valueType,
      guidanceBasis: entryGuidanceBasis,
      ...(entryDerivationBasis ? { derivationBasis: entryDerivationBasis } : {}),
      currentRange,
      isHistorical,
      derivedFromDriverIds,
      revisions: recomputeRevisionDirections(sanitizedRevs),
    });
  });

  return {
    entries,
    verifiedCitationCount,
    unverifiedCitationCount,
    analystSourceCount,
  };
}
