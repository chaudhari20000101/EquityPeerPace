import { useEffect, useState, type FormEvent } from 'react';
import type {
  CompanyPeerData,
  GuidanceBasis,
  GuidanceFrequency,
  GuidanceMetric,
  GuidanceSourceType,
  GuidanceValueType,
} from '../types/financial.ts';
import {
  GUIDANCE_METRIC_META,
  GUIDANCE_SOURCE_LABELS,
  formatSpeakerAttribution,
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  parseQualitativeGuidancePhrase,
} from '../utils/guidance.ts';
import type { NewGuidanceEntryInput } from '../components/GuidanceSection.tsx';
import type { GuidanceEntryPrefill } from '../components/guidance/GuidanceEntryForm.tsx';

interface UseGuidanceEntryFormParams {
  activePeer: CompanyPeerData;
  periodSuggestions: { quarters: string[]; years: string[] };
  prefill?: GuidanceEntryPrefill | null;
  onSubmit: (peer: CompanyPeerData, input: NewGuidanceEntryInput) => void;
}

export function useGuidanceEntryForm({
  activePeer,
  periodSuggestions,
  prefill,
  onSubmit,
}: UseGuidanceEntryFormParams) {
  const [metric, setMetric] = useState<GuidanceMetric>(prefill?.metric ?? 'sales');
  const [frequency, setFrequency] = useState<GuidanceFrequency>(prefill?.frequency ?? 'yearly');
  const [periodLabel, setPeriodLabel] = useState(prefill?.periodLabel ?? 'FY27E');
  const [valueType, setValueType] = useState<GuidanceValueType>(
    prefill?.valueType ?? 'growth_pct',
  );
  const [guidanceBasis, setGuidanceBasis] = useState<GuidanceBasis>('direct');
  const [derivationBasis, setDerivationBasis] = useState('');
  const [rawPhrase, setRawPhrase] = useState('');
  const [lowStr, setLowStr] = useState('');
  const [midStr, setMidStr] = useState('');
  const [highStr, setHighStr] = useState('');
  const [asOfQuarter, setAsOfQuarter] = useState('Q1 FY27');
  const [reportedDate, setReportedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [speakerName, setSpeakerName] = useState('');
  const [speakerDesignation, setSpeakerDesignation] = useState('');
  const [sourceType, setSourceType] = useState<GuidanceSourceType>('concall');
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [quote, setQuote] = useState('');
  const [selectedDriverIds, setSelectedDriverIds] = useState<string[]>([]);
  const [rangeFormError, setRangeFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!prefill) return;
    setMetric(prefill.metric);
    setFrequency(prefill.frequency);
    setPeriodLabel(prefill.periodLabel);
    setValueType(prefill.valueType);
    setRangeFormError(null);
  }, [prefill]);

  const handleMetricChange = (nextMetric: GuidanceMetric) => {
    setMetric(nextMetric);
    const meta = GUIDANCE_METRIC_META[nextMetric];
    setValueType(meta.defaultValueType);
    if (meta.defaultFrequency !== frequency) {
      setFrequency(meta.defaultFrequency);
      if (meta.defaultFrequency === 'quarterly' && periodSuggestions.quarters.length > 0) {
        setPeriodLabel(periodSuggestions.quarters[periodSuggestions.quarters.length - 1]);
      } else if (meta.defaultFrequency === 'yearly' && periodSuggestions.years.length > 0) {
        setPeriodLabel(periodSuggestions.years[0]);
      }
    }
  };

  const handleFrequencyChange = (nextFreq: GuidanceFrequency) => {
    setFrequency(nextFreq);
    if (nextFreq === 'quarterly' && periodSuggestions.quarters.length > 0) {
      setPeriodLabel(periodSuggestions.quarters[periodSuggestions.quarters.length - 1]);
    } else if (nextFreq === 'yearly' && periodSuggestions.years.length > 0) {
      setPeriodLabel(periodSuggestions.years[0]);
    }
  };

  const handlePhraseInputChange = (val: string) => {
    setRawPhrase(val);
    const parsed = parseQualitativeGuidancePhrase(val);
    if (parsed) {
      setLowStr(String(parsed.low));
      setMidStr(String(parsed.mid));
      setHighStr(String(parsed.high));
    }
  };

  const toggleDriverId = (id: string) => {
    setSelectedDriverIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleRangeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const lowNum = Number.parseFloat(lowStr);
    const highNum = Number.parseFloat(highStr);
    const midNum = midStr.trim() ? Number.parseFloat(midStr) : null;

    if (!periodLabel.trim()) {
      setRangeFormError('Enter a target period (e.g., Sep 2025, FY27E, FY28E).');
      return;
    }
    if (!Number.isFinite(lowNum) || !Number.isFinite(highNum)) {
      setRangeFormError(
        'Enter numeric Low and High bounds (or type a phrase like "low double-digit").',
      );
      return;
    }

    const halfYear = normalizeHalfYearPeriodLabel(periodLabel.trim());
    const effectivePeriodLabel = halfYear ? halfYear.normalizedLabel : periodLabel.trim();
    const effectiveFrequency: GuidanceFrequency = halfYear ? 'quarterly' : frequency;
    const effectiveBasis: GuidanceBasis = halfYear ? 'estimated' : guidanceBasis;
    const effectiveDerivation =
      derivationBasis.trim() ||
      (halfYear
        ? `Estimated for ending quarter (${halfYear.normalizedLabel}) from ${halfYear.halfLabel} guidance.`
        : undefined);

    if (effectiveBasis === 'estimated' && !effectiveDerivation) {
      setRangeFormError(
        'For Estimated / Derived guidance, briefly note how the range was derived in Derivation Basis.',
      );
      return;
    }

    const norm = normalizeGuidanceRange(lowNum, highNum, midNum, rawPhrase.trim() || undefined);
    const cleanUrl = sourceUrl.trim();
    const safeUrl = cleanUrl && /^https?:\/\//i.test(cleanUrl) ? cleanUrl : undefined;
    const formattedSpeaker = formatSpeakerAttribution(undefined, speakerName, speakerDesignation);

    onSubmit(activePeer, {
      metric,
      frequency: effectiveFrequency,
      periodLabel: effectivePeriodLabel,
      valueType,
      guidanceBasis: effectiveBasis,
      ...(effectiveDerivation ? { derivationBasis: effectiveDerivation } : {}),
      low: norm.low,
      mid: norm.mid,
      high: norm.high,
      ...(norm.rawPhrase ? { rawPhrase: norm.rawPhrase } : {}),
      asOfQuarter: asOfQuarter.trim() || 'Q1',
      reportedDate: reportedDate || new Date().toISOString().slice(0, 10),
      speaker: formattedSpeaker,
      ...(speakerName.trim() ? { speakerName: speakerName.trim() } : {}),
      ...(speakerDesignation.trim() ? { speakerDesignation: speakerDesignation.trim() } : {}),
      sourceType,
      sourceTitle:
        sourceTitle.trim() ||
        `${asOfQuarter.trim() || 'Call'} ${GUIDANCE_SOURCE_LABELS[sourceType]}`,
      ...(safeUrl ? { sourceUrl: safeUrl } : {}),
      quote:
        quote.trim() ||
        norm.rawPhrase ||
        `${effectivePeriodLabel} guided ${norm.low}–${norm.high}`,
      derivedFromDriverIds: selectedDriverIds,
    });
  };

  return {
    metric,
    frequency,
    periodLabel,
    setPeriodLabel,
    valueType,
    setValueType,
    guidanceBasis,
    setGuidanceBasis,
    derivationBasis,
    setDerivationBasis,
    rawPhrase,
    lowStr,
    setLowStr,
    midStr,
    setMidStr,
    highStr,
    setHighStr,
    asOfQuarter,
    setAsOfQuarter,
    reportedDate,
    setReportedDate,
    speakerName,
    setSpeakerName,
    speakerDesignation,
    setSpeakerDesignation,
    sourceType,
    setSourceType,
    sourceTitle,
    setSourceTitle,
    sourceUrl,
    setSourceUrl,
    quote,
    setQuote,
    selectedDriverIds,
    rangeFormError,
    handleMetricChange,
    handleFrequencyChange,
    handlePhraseInputChange,
    toggleDriverId,
    handleRangeSubmit,
  };
}
