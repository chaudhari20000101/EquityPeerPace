import type {
  GuidanceBasis,
  GuidanceDriverReference,
  GuidanceFrequency,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
} from '../../src/types/financial.ts';
import {
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  parseQualitativeGuidancePhrase,
  parseSpeakerAttribution,
  recomputeRevisionDirections,
  resolveGuidancePeriodDate,
} from '../../src/utils/guidance.ts';
import {
  coerceFrequency,
  coerceGuidanceBasis,
  coerceIsoDate,
  coerceMetric,
  coerceSectorType,
  coerceSourceType,
  coerceValueType,
  isSafeHttpUrl,
  toFiniteNumberOrNull,
} from './guidanceCoercers.ts';

function resolveRawRange(
  rawLow: unknown,
  rawHigh: unknown,
  rawMid: unknown,
  phrase?: string,
): { low: number; high: number; mid: number | null } | null {
  let low = toFiniteNumberOrNull(rawLow);
  let mid = toFiniteNumberOrNull(rawMid);
  let high = toFiniteNumberOrNull(rawHigh);

  if (low === null && high === null && mid === null && phrase) {
    const parsedPhrase = parseQualitativeGuidancePhrase(phrase);
    if (parsedPhrase) {
      low = parsedPhrase.low;
      mid = parsedPhrase.mid;
      high = parsedPhrase.high;
    }
  }

  if (low === null && high === null && mid !== null) {
    low = mid;
    high = mid;
  } else if (low !== null && high === null) {
    high = mid ?? low;
  } else if (high !== null && low === null) {
    low = mid ?? high;
  }

  if (low === null || high === null) return null;
  return { low, high, mid };
}

export function sanitizeExtractedDrivers(
  rawDrivers: unknown,
  opts: {
    ticker: string;
    todayIso: string;
    defaultSourceUrl?: string;
    sourceSummary?: unknown;
  },
): GuidanceDriverReference[] {
  const drivers: GuidanceDriverReference[] = [];
  if (!Array.isArray(rawDrivers)) return drivers;

  rawDrivers.slice(0, 8).forEach((rawDrv, idx) => {
    const driverName = String(rawDrv?.driverName || '').trim();
    const guidedRangeText = String(rawDrv?.guidedRangeText || '').trim();
    if (!driverName || !guidedRangeText) return;

    const targetMetrics = Array.isArray(rawDrv.targetMetrics)
      ? rawDrv.targetMetrics
          .map(coerceMetric)
          .filter((m: GuidanceMetric | null): m is GuidanceMetric => m !== null)
      : (['sales'] as GuidanceMetric[]);

    const safeUrl =
      typeof rawDrv.sourceUrl === 'string' && isSafeHttpUrl(rawDrv.sourceUrl)
        ? rawDrv.sourceUrl
        : opts.defaultSourceUrl;

    const drvSpeaker = parseSpeakerAttribution(
      rawDrv.speaker,
      rawDrv.speakerName,
      rawDrv.speakerDesignation,
    );

    drivers.push({
      id: `drv-${opts.ticker}-${Date.now()}-${idx}`,
      sectorType: coerceSectorType(rawDrv.sectorType),
      driverName: driverName.slice(0, 100),
      guidedRangeText: guidedRangeText.slice(0, 120),
      targetMetrics: targetMetrics.length > 0 ? targetMetrics : ['sales'],
      derivationNote: String(rawDrv.derivationNote || 'Impacts top-line/margin trajectory').trim().slice(0, 240),
      speaker: drvSpeaker.display.slice(0, 100),
      ...(drvSpeaker.speakerName ? { speakerName: drvSpeaker.speakerName.slice(0, 80) } : {}),
      ...(drvSpeaker.speakerDesignation
        ? { speakerDesignation: drvSpeaker.speakerDesignation.slice(0, 80) }
        : {}),
      sourceType: coerceSourceType(rawDrv.sourceType),
      sourceDate: coerceIsoDate(rawDrv.sourceDate, opts.todayIso),
      sourceTitle: String(rawDrv.sourceTitle || opts.sourceSummary || 'Concall / Business Update').trim().slice(0, 120),
      ...(safeUrl ? { sourceUrl: safeUrl } : {}),
    });
  });

  return drivers;
}

export function sanitizeExtractedEntries(
  rawEntries: unknown,
  drivers: GuidanceDriverReference[],
  opts: {
    ticker: string;
    todayIso: string;
    defaultSourceUrl?: string;
    sourceSummary?: unknown;
  },
): GuidancePeriodEntry[] {
  const entries: GuidancePeriodEntry[] = [];
  if (!Array.isArray(rawEntries)) return entries;

  rawEntries.slice(0, 16).forEach((rawEntry, idx) => {
    const metric = coerceMetric(rawEntry?.metric);
    const rawPeriodLabel = String(rawEntry?.periodLabel || '').trim();
    if (!metric || !rawPeriodLabel) return;

    const halfYear = normalizeHalfYearPeriodLabel(rawPeriodLabel);
    const periodLabel = halfYear ? halfYear.normalizedLabel : rawPeriodLabel;
    const frequency: GuidanceFrequency = halfYear
      ? 'quarterly'
      : coerceFrequency(rawEntry.frequency, periodLabel);
    const valueType = coerceValueType(rawEntry.valueType, metric);
    const periodEndDate = halfYear
      ? halfYear.periodEndDate
      : resolveGuidancePeriodDate(periodLabel, frequency);
    const rawPhrase =
      typeof rawEntry.rawPhrase === 'string' && rawEntry.rawPhrase.trim()
        ? rawEntry.rawPhrase.trim().slice(0, 100)
        : undefined;
    const rawDerivation =
      typeof rawEntry.derivationBasis === 'string' && rawEntry.derivationBasis.trim()
        ? rawEntry.derivationBasis.trim().slice(0, 400)
        : undefined;
    const entryDerivationBasis =
      rawDerivation ??
      (halfYear
        ? `Estimated for ending quarter (${halfYear.normalizedLabel}) from ${halfYear.halfLabel} guidance.`
        : undefined);
    const entryGuidanceBasis: GuidanceBasis = halfYear
      ? 'estimated'
      : coerceGuidanceBasis(rawEntry.guidanceBasis, entryDerivationBasis);

    const resolvedRange = resolveRawRange(rawEntry.low, rawEntry.high, rawEntry.mid, rawPhrase);
    if (!resolvedRange) return;
    const currentRange = normalizeGuidanceRange(
      resolvedRange.low,
      resolvedRange.high,
      resolvedRange.mid,
      rawPhrase,
    );

    const rawRevs = Array.isArray(rawEntry.revisions) ? rawEntry.revisions : [];
    const sanitizedRevs: GuidanceRevisionSnapshot[] = [];

    rawRevs.slice(0, 6).forEach((rev: Record<string, unknown>, rIdx: number) => {
      const rPhrase =
        typeof rev?.rawPhrase === 'string' && rev.rawPhrase.trim()
          ? rev.rawPhrase.trim().slice(0, 100)
          : rawPhrase;
      const revRange = resolveRawRange(rev?.low, rev?.high, rev?.mid, rPhrase);
      if (!revRange) return;

      const rNorm = normalizeGuidanceRange(revRange.low, revRange.high, revRange.mid, rPhrase);
      const safeUrl =
        typeof rev?.sourceUrl === 'string' && isSafeHttpUrl(rev.sourceUrl)
          ? rev.sourceUrl
          : opts.defaultSourceUrl;
      const revSpeaker = parseSpeakerAttribution(
        typeof rev?.speaker === 'string' ? rev.speaker : undefined,
        typeof rev?.speakerName === 'string' ? rev.speakerName : undefined,
        typeof rev?.speakerDesignation === 'string' ? rev.speakerDesignation : undefined,
      );
      const revDerivation =
        typeof rev?.derivationBasis === 'string' && rev.derivationBasis.trim()
          ? rev.derivationBasis.trim().slice(0, 400)
          : entryDerivationBasis;
      const revBasis: GuidanceBasis = rev?.guidanceBasis
        ? coerceGuidanceBasis(rev.guidanceBasis, revDerivation)
        : entryGuidanceBasis;

      sanitizedRevs.push({
        id: `rev-${opts.ticker}-${Date.now()}-${idx}-${rIdx}`,
        asOfQuarter: String(rev?.asOfQuarter || 'Latest Call').trim().slice(0, 32),
        reportedDate: coerceIsoDate(rev?.reportedDate, opts.todayIso),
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
        sourceType: coerceSourceType(rev?.sourceType),
        sourceTitle: String(rev?.sourceTitle || opts.sourceSummary || 'Earnings Call').trim().slice(0, 120),
        ...(safeUrl ? { sourceUrl: safeUrl } : {}),
        quote: String(rev?.quote || rNorm.rawPhrase || `Guided ${periodLabel} ${metric}`).trim().slice(0, 260),
      });
    });

    if (sanitizedRevs.length === 0) {
      sanitizedRevs.push({
        id: `rev-${opts.ticker}-${Date.now()}-${idx}-0`,
        asOfQuarter: 'Latest Call',
        reportedDate: opts.todayIso,
        low: currentRange.low,
        mid: currentRange.mid,
        high: currentRange.high,
        ...(currentRange.rawPhrase ? { rawPhrase: currentRange.rawPhrase } : {}),
        guidanceBasis: entryGuidanceBasis,
        ...(entryDerivationBasis ? { derivationBasis: entryDerivationBasis } : {}),
        direction: 'initial',
        speaker: 'Management',
        sourceType: 'concall',
        sourceTitle: String(opts.sourceSummary || 'Recent Concall / Presentation').slice(0, 120),
        ...(opts.defaultSourceUrl ? { sourceUrl: opts.defaultSourceUrl } : {}),
        quote: currentRange.rawPhrase || `Guided ${periodLabel} range`,
      });
    }

    const linkedDriverIds = drivers
      .filter((d) => d.targetMetrics.includes(metric))
      .map((d) => d.id);

    entries.push({
      id: `entry-${opts.ticker}-${Date.now()}-${idx}`,
      metric,
      frequency,
      periodLabel: periodLabel.slice(0, 24),
      periodEndDate,
      valueType,
      guidanceBasis: entryGuidanceBasis,
      ...(entryDerivationBasis ? { derivationBasis: entryDerivationBasis } : {}),
      currentRange,
      isHistorical: Boolean(rawEntry.isHistorical),
      derivedFromDriverIds: linkedDriverIds,
      revisions: recomputeRevisionDirections(sanitizedRevs),
      origin: 'ai_web',
    });
  });

  return entries;
}
