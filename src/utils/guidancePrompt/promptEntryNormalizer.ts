import type {
  CompanyPeerData,
  GuidanceBasis,
  GuidanceDriverReference,
  GuidanceFrequency,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
} from '../../types/financial.ts';
import {
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  parseQualitativeGuidancePhrase,
  parseSpeakerAttribution,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from '../guidance.ts';
import {
  coerceFrequency,
  coerceGuidanceBasis,
  coerceIsoDate,
  coerceMetric,
  coerceSourceType,
  coerceValueType,
  inferIsHistorical,
  isSafeHttpUrl,
  isVerifiedPrimaryHttpUrl,
  toFiniteNumberOrNull,
} from './promptCoercers.ts';
import {
  isNonHttpTemplatePlaceholder,
  resolveSourceRefFromMap,
  type NormalizedSourceRef,
} from './promptJsonExtract.ts';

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

    // Parse revision snapshots first so if top-level low/high were omitted, latest revision supplies them
    const rawRevs = Array.isArray(item.revisions) ? item.revisions : [];
    const sanitizedRevs: GuidanceRevisionSnapshot[] = [];

    rawRevs.forEach((rawRev, rIdx) => {
      if (!rawRev || typeof rawRev !== 'object') return;
      const rev = rawRev as Record<string, unknown>;
      const revRef = resolveSourceRefFromMap(rev, sourceById) ?? entrySourceRef;
      const rPhrase =
        typeof rev.rawPhrase === 'string' && rev.rawPhrase.trim()
          ? rev.rawPhrase.trim().slice(0, 120)
          : rawPhrase;

      let rLow = toFiniteNumberOrNull(rev.low ?? rev.value);
      let rMid = toFiniteNumberOrNull(rev.mid);
      let rHigh = toFiniteNumberOrNull(rev.high);

      if (rLow === null && rHigh === null && rMid === null && rPhrase) {
        const p = parseQualitativeGuidancePhrase(rPhrase);
        if (p) {
          rLow = p.low;
          rMid = p.mid;
          rHigh = p.high;
        }
      }
      if (rLow === null && rHigh === null && rMid !== null) {
        rLow = rMid;
        rHigh = rMid;
      } else if (rLow !== null && rHigh === null) {
        rHigh = rMid ?? rLow;
      } else if (rHigh !== null && rLow === null) {
        rLow = rMid ?? rHigh;
      }
      if (rLow === null || rHigh === null) return;

      const rNorm = normalizeGuidanceRange(rLow, rHigh, rMid, rPhrase);
      const safeUrl =
        isSafeHttpUrl(rev.sourceUrl) && !isNonHttpTemplatePlaceholder(rev.sourceUrl)
          ? rev.sourceUrl.trim()
          : revRef?.url ?? defaultSourceUrl;
      const revId =
        typeof rev.id === 'string' && rev.id.trim()
          ? rev.id.trim()
          : `rev-ext-${resolvedTicker}-${idx}-${rIdx}`;
      const revSpeaker = parseSpeakerAttribution(
        typeof rev.speaker === 'string' ? rev.speaker : undefined,
        typeof rev.speakerName === 'string' ? rev.speakerName : undefined,
        typeof rev.speakerDesignation === 'string' ? rev.speakerDesignation : undefined,
      );
      const revDerivation =
        typeof rev.derivationBasis === 'string' && rev.derivationBasis.trim()
          ? rev.derivationBasis.trim().slice(0, 400)
          : entryDerivationBasis;
      const revBasis: GuidanceBasis =
        rev.guidanceBasis != null || rev.basis != null
          ? coerceGuidanceBasis(rev.guidanceBasis ?? rev.basis, revDerivation)
          : entryGuidanceBasis;
      const resolvedSrcType =
        rev.sourceType != null
          ? coerceSourceType(rev.sourceType)
          : revRef?.sourceType ?? (item.sourceType != null ? coerceSourceType(item.sourceType) : 'concall');
      if (rev.sourceType != null && resolvedSrcType === 'analyst' && !revRef) {
        analystSourceCount++;
      }

      const quoteText = String(rev.quote ?? rNorm.rawPhrase ?? `Guided ${periodLabel} ${metric}`)
        .trim()
        .slice(0, 300);
      const hasRealQuote = typeof rev.quote === 'string' && rev.quote.trim().length >= 8;

      if (
        safeUrl &&
        isVerifiedPrimaryHttpUrl(safeUrl) &&
        resolvedSrcType !== 'analyst' &&
        hasRealQuote
      ) {
        verifiedCitationCount++;
      } else {
        unverifiedCitationCount++;
      }

      sanitizedRevs.push({
        id: revId,
        asOfQuarter: String(rev.asOfQuarter ?? rev.asOf ?? item.asOf ?? 'Latest Call')
          .trim()
          .slice(0, 36),
        reportedDate: coerceIsoDate(rev.reportedDate ?? rev.date ?? revRef?.date, todayIso),
        low: rNorm.low,
        mid: rNorm.mid,
        high: rNorm.high,
        ...(rNorm.rawPhrase ? { rawPhrase: rNorm.rawPhrase } : {}),
        guidanceBasis: revBasis,
        ...(revDerivation ? { derivationBasis: revDerivation } : {}),
        direction: 'initial',
        speaker: revSpeaker.display.slice(0, 100),
        ...(revSpeaker.speakerName ? { speakerName: revSpeaker.speakerName.slice(0, 80) } : {}),
        ...(revSpeaker.speakerDesignation
          ? { speakerDesignation: revSpeaker.speakerDesignation.slice(0, 80) }
          : {}),
        sourceType: resolvedSrcType,
        sourceTitle: String(rev.sourceTitle ?? revRef?.title ?? sourceSummary).trim().slice(0, 120),
        ...(safeUrl ? { sourceUrl: safeUrl } : {}),
        quote: quoteText,
      });
    });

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
      const entrySpeaker = parseSpeakerAttribution(
        typeof item.speaker === 'string' ? item.speaker : undefined,
        typeof item.speakerName === 'string' ? item.speakerName : undefined,
        typeof item.speakerDesignation === 'string' ? item.speakerDesignation : undefined,
      );
      const entrySourceUrl =
        isSafeHttpUrl(item.sourceUrl) && !isNonHttpTemplatePlaceholder(item.sourceUrl)
          ? item.sourceUrl.trim()
          : entrySourceRef?.url ?? defaultSourceUrl;
      const entrySourceTitle =
        typeof item.sourceTitle === 'string' && item.sourceTitle.trim()
          ? item.sourceTitle.trim().slice(0, 120)
          : entrySourceRef?.title ?? sourceSummary.slice(0, 120);
      const entryReportedDate = coerceIsoDate(
        item.reportedDate ?? item.date ?? entrySourceRef?.date,
        todayIso,
      );
      const entryAsOf =
        typeof item.asOfQuarter === 'string' && item.asOfQuarter.trim()
          ? item.asOfQuarter.trim().slice(0, 40)
          : typeof item.asOf === 'string' && item.asOf.trim()
            ? item.asOf.trim().slice(0, 40)
            : 'External Import';
      const resolvedSrcType =
        item.sourceType != null
          ? coerceSourceType(item.sourceType)
          : entrySourceRef?.sourceType ?? 'concall';
      if (item.sourceType != null && resolvedSrcType === 'analyst' && !entrySourceRef) {
        analystSourceCount++;
      }

      const hasRealQuote = typeof item.quote === 'string' && item.quote.trim().length >= 8;
      const entryQuote = hasRealQuote
        ? (item.quote as string).trim().slice(0, 300)
        : currentRange.rawPhrase || `Guided ${periodLabel} range`;

      if (
        entrySourceUrl &&
        isVerifiedPrimaryHttpUrl(entrySourceUrl) &&
        resolvedSrcType !== 'analyst' &&
        hasRealQuote
      ) {
        verifiedCitationCount++;
      } else {
        unverifiedCitationCount++;
      }

      sanitizedRevs.push({
        id: `rev-ext-${resolvedTicker}-${idx}-0`,
        asOfQuarter: entryAsOf,
        reportedDate: entryReportedDate,
        low: currentRange.low,
        mid: currentRange.mid,
        high: currentRange.high,
        ...(currentRange.rawPhrase ? { rawPhrase: currentRange.rawPhrase } : {}),
        guidanceBasis: entryGuidanceBasis,
        ...(entryDerivationBasis ? { derivationBasis: entryDerivationBasis } : {}),
        direction: 'initial',
        speaker: entrySpeaker.display.slice(0, 100),
        ...(entrySpeaker.speakerName
          ? { speakerName: entrySpeaker.speakerName.slice(0, 80) }
          : {}),
        ...(entrySpeaker.speakerDesignation
          ? { speakerDesignation: entrySpeaker.speakerDesignation.slice(0, 80) }
          : {}),
        sourceType: resolvedSrcType,
        sourceTitle: entrySourceTitle,
        ...(entrySourceUrl ? { sourceUrl: entrySourceUrl } : {}),
        quote: entryQuote,
      });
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
