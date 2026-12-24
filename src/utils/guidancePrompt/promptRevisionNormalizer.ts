import type {
  GuidanceBasis,
  GuidanceMetric,
  GuidanceRange,
  GuidanceRevisionSnapshot,
} from '../../types/financial.ts';
import {
  normalizeGuidanceRange,
  parseQualitativeGuidancePhrase,
  parseSpeakerAttribution,
} from '../guidance.ts';
import {
  coerceGuidanceBasis,
  coerceIsoDate,
  coerceSourceType,
  isSafeHttpUrl,
  isVerifiedPrimaryHttpUrl,
  toFiniteNumberOrNull,
} from './promptCoercers.ts';
import {
  isNonHttpTemplatePlaceholder,
  resolveSourceRefFromMap,
  type NormalizedSourceRef,
} from './promptJsonExtract.ts';

export function normalizeGuidanceRevisions(params: {
  rawRevs: unknown[];
  item: Record<string, unknown>;
  resolvedTicker: string;
  entryIdx: number;
  metric: GuidanceMetric;
  periodLabel: string;
  rawPhrase: string | undefined;
  entrySourceRef: NormalizedSourceRef | null | undefined;
  entryGuidanceBasis: GuidanceBasis;
  entryDerivationBasis: string | undefined;
  sourceById: Map<string, NormalizedSourceRef>;
  defaultSourceUrl: string | undefined;
  sourceSummary: string;
  todayIso: string;
}): {
  sanitizedRevs: GuidanceRevisionSnapshot[];
  verifiedCitationCount: number;
  unverifiedCitationCount: number;
  analystSourceCount: number;
} {
  const {
    rawRevs,
    item,
    resolvedTicker,
    entryIdx,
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
  } = params;

  const sanitizedRevs: GuidanceRevisionSnapshot[] = [];
  let verifiedCitationCount = 0;
  let unverifiedCitationCount = 0;
  let analystSourceCount = 0;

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
        : `rev-ext-${resolvedTicker}-${entryIdx}-${rIdx}`;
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

  return {
    sanitizedRevs,
    verifiedCitationCount,
    unverifiedCitationCount,
    analystSourceCount,
  };
}

export function buildFallbackEntryRevision(params: {
  item: Record<string, unknown>;
  resolvedTicker: string;
  entryIdx: number;
  periodLabel: string;
  currentRange: GuidanceRange;
  entrySourceRef: NormalizedSourceRef | null | undefined;
  entryGuidanceBasis: GuidanceBasis;
  entryDerivationBasis: string | undefined;
  defaultSourceUrl: string | undefined;
  sourceSummary: string;
  todayIso: string;
}): {
  revision: GuidanceRevisionSnapshot;
  verifiedCitationDelta: number;
  unverifiedCitationDelta: number;
  analystSourceDelta: number;
} {
  const {
    item,
    resolvedTicker,
    entryIdx,
    periodLabel,
    currentRange,
    entrySourceRef,
    entryGuidanceBasis,
    entryDerivationBasis,
    defaultSourceUrl,
    sourceSummary,
    todayIso,
  } = params;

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
  const analystSourceDelta =
    item.sourceType != null && resolvedSrcType === 'analyst' && !entrySourceRef ? 1 : 0;

  const hasRealQuote = typeof item.quote === 'string' && item.quote.trim().length >= 8;
  const entryQuote = hasRealQuote
    ? (item.quote as string).trim().slice(0, 300)
    : currentRange.rawPhrase || `Guided ${periodLabel} range`;

  const isVerified =
    Boolean(entrySourceUrl) &&
    isVerifiedPrimaryHttpUrl(entrySourceUrl!) &&
    resolvedSrcType !== 'analyst' &&
    hasRealQuote;

  return {
    revision: {
      id: `rev-ext-${resolvedTicker}-${entryIdx}-0`,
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
    },
    verifiedCitationDelta: isVerified ? 1 : 0,
    unverifiedCitationDelta: isVerified ? 0 : 1,
    analystSourceDelta,
  };
}
