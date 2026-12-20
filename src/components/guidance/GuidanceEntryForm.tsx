import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceBasis,
  GuidanceDriverReference,
  GuidanceFrequency,
  GuidanceMetric,
  GuidanceSourceType,
  GuidanceValueType,
} from '../../types/financial.ts';
import {
  GUIDANCE_METRIC_META,
  GUIDANCE_SOURCE_LABELS,
  formatSpeakerAttribution,
  normalizeGuidanceRange,
  normalizeHalfYearPeriodLabel,
  parseQualitativeGuidancePhrase,
  resolveGuidancePeriodDate,
} from '../../utils/guidance.ts';
import type { NewGuidanceEntryInput } from '../GuidanceSection.tsx';
import { SOURCE_TYPE_OPTIONS, VALUE_TYPE_LABELS } from './guidanceDisplay.ts';

export interface GuidanceEntryPrefill {
  metric: GuidanceMetric;
  frequency: GuidanceFrequency;
  periodLabel: string;
  valueType: GuidanceValueType;
  nonce: number;
}

interface GuidanceEntryFormProps {
  activePeer: CompanyPeerData;
  drivers: GuidanceDriverReference[];
  periodSuggestions: { quarters: string[]; years: string[] };
  prefill?: GuidanceEntryPrefill | null;
  onSubmit: (peer: CompanyPeerData, input: NewGuidanceEntryInput) => void;
  onClose: () => void;
}

export function GuidanceEntryForm({
  activePeer,
  drivers,
  periodSuggestions,
  prefill,
  onSubmit,
  onClose,
}: GuidanceEntryFormProps) {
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

  return (
    <form
      onSubmit={handleRangeSubmit}
      data-testid="add-guidance-range-form"
      className="mx-5 mt-4 p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md space-y-3.5"
    >
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
          Record Guidance Range ({activePeer.ticker}) — Past 4Q or Forward up to 3Y
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Add Range form"
          className="text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {rangeFormError && (
        <div
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded px-3 py-2"
        >
          {rangeFormError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor="guid-metric" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Parameter
          </label>
          <select
            id="guid-metric"
            data-testid="guid-metric-select"
            value={metric}
            onChange={(e) => handleMetricChange(e.target.value as GuidanceMetric)}
            className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <optgroup label="Core P&L">
              <option value="sales">Sales / Revenue</option>
              <option value="opm">OPM / NIM (%)</option>
              <option value="ebitda">EBITDA / Operating Profit</option>
              <option value="net_profit">Net Profit (PAT)</option>
              <option value="eps">EPS (₹)</option>
            </optgroup>
            <optgroup label="Capital & Balance Sheet">
              <option value="capex">Capex / CWIP (₹ Cr)</option>
              <option value="borrowings">Borrowings / Debt (₹ Cr · Lower is better)</option>
            </optgroup>
            <optgroup label="Asset Quality & Efficiency">
              <option value="gross_npa">Gross NPA (% · Lower is better)</option>
              <option value="net_npa">Net NPA (% · Lower is better)</option>
              <option value="inventory_days">Inventory Days (Lower is better)</option>
            </optgroup>
          </select>
        </div>

        <div>
          <label htmlFor="guid-freq" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Cadence
          </label>
          <select
            id="guid-freq"
            value={frequency}
            onChange={(e) => handleFrequencyChange(e.target.value as GuidanceFrequency)}
            className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="yearly">Yearly (FY26E–FY28E)</option>
            <option value="quarterly">Quarterly (Past 4Q / Next Q)</option>
          </select>
        </div>

        <div>
          <label htmlFor="guid-period" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Target Period *
          </label>
          <input
            id="guid-period"
            type="text"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            placeholder={frequency === 'quarterly' ? 'e.g. Sep 2025, Q2 FY26, or H1 FY26' : 'e.g. FY27E'}
            className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex flex-wrap gap-1.5 mt-1">
            {(frequency === 'quarterly'
              ? periodSuggestions.quarters
              : periodSuggestions.years
            ).map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setPeriodLabel(suggestion)}
                className="text-[10px] font-mono text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {suggestion}
              </button>
            ))}
          </div>
          {normalizeHalfYearPeriodLabel(periodLabel) && (
            <div className="text-[10px] text-amber-800 dark:text-amber-300 mt-0.5">
              Maps to ending quarter{' '}
              <strong className="font-mono">
                {normalizeHalfYearPeriodLabel(periodLabel)!.normalizedLabel}
              </strong>{' '}
              as Estimated
            </div>
          )}
        </div>

        <div>
          <label htmlFor="guid-valtype" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Unit / Scale
          </label>
          <select
            id="guid-valtype"
            value={valueType}
            onChange={(e) => setValueType(e.target.value as GuidanceValueType)}
            className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {GUIDANCE_METRIC_META[metric].allowedValueTypes.map((vt) => (
              <option key={vt} value={vt}>
                {VALUE_TYPE_LABELS[vt]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Guidance Basis (Direct vs. Estimated / Derived) + Derivation Basis */}
      <div className="grid grid-cols-1 lg:grid-cols-6 gap-3 items-start">
        <div className="lg:col-span-2">
          <div className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Guidance Basis
          </div>
          <div
            className="inline-flex w-full p-0.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded"
            role="group"
            aria-label="Guidance basis"
          >
            <button
              type="button"
              data-testid="guid-basis-direct-btn"
              aria-pressed={guidanceBasis === 'direct'}
              onClick={() => setGuidanceBasis('direct')}
              className={`flex-1 h-7 text-xs font-semibold rounded transition-colors cursor-pointer ${
                guidanceBasis === 'direct'
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Direct
            </button>
            <button
              type="button"
              data-testid="guid-basis-estimated-btn"
              aria-pressed={guidanceBasis === 'estimated'}
              onClick={() => setGuidanceBasis('estimated')}
              className={`flex-1 h-7 text-xs font-semibold rounded transition-colors cursor-pointer ${
                guidanceBasis === 'estimated'
                  ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Estimated / Derived
            </button>
          </div>
        </div>

        <div className="lg:col-span-4">
          <label
            htmlFor="guid-derivation"
            className={`block text-[11px] font-medium mb-1 ${
              guidanceBasis === 'estimated'
                ? 'text-amber-800 dark:text-amber-300 font-semibold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Derivation Basis {guidanceBasis === 'estimated' ? '*' : '(Optional)'}
          </label>
          <input
            id="guid-derivation"
            data-testid="guid-derivation-input"
            type="text"
            value={derivationBasis}
            onChange={(e) => setDerivationBasis(e.target.value)}
            placeholder="How this range was derived (e.g. 220 stores × ₹14k/sqft + 15.5% OPM -> implied PAT/EBITDA)"
            className={`w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 ${
              guidanceBasis === 'estimated'
                ? 'border-amber-400 dark:border-amber-600'
                : 'border-slate-300 dark:border-slate-700'
            }`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-3">
          <label htmlFor="guid-phrase" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Verbatim Phrase (auto-parses “low double-digit”, “high single-digit”, “20-25%”)
          </label>
          <input
            id="guid-phrase"
            type="text"
            value={rawPhrase}
            onChange={(e) => handlePhraseInputChange(e.target.value)}
            placeholder='e.g. "low double-digit" or "20-25%" or "mid-teens"'
            className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="guid-low" className="block text-[11px] font-medium text-amber-800 dark:text-amber-400 mb-1">
            Low *
          </label>
          <input
            id="guid-low"
            type="number"
            step="0.1"
            value={lowStr}
            onChange={(e) => setLowStr(e.target.value)}
            placeholder="Low"
            className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="guid-mid" className="block text-[11px] font-medium text-blue-800 dark:text-blue-400 mb-1">
            Mid
          </label>
          <input
            id="guid-mid"
            type="number"
            step="0.1"
            value={midStr}
            onChange={(e) => setMidStr(e.target.value)}
            placeholder="Auto"
            className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="guid-high" className="block text-[11px] font-medium text-emerald-800 dark:text-emerald-400 mb-1">
            High *
          </label>
          <input
            id="guid-high"
            type="number"
            step="0.1"
            value={highStr}
            onChange={(e) => setHighStr(e.target.value)}
            placeholder="High"
            className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <label htmlFor="guid-asof" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            As-Of Quarter
          </label>
          <input
            id="guid-asof"
            type="text"
            value={asOfQuarter}
            onChange={(e) => setAsOfQuarter(e.target.value)}
            placeholder="e.g. Q1 FY26"
            className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="guid-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Source Date
          </label>
          <input
            id="guid-date"
            type="date"
            value={reportedDate}
            onChange={(e) => setReportedDate(e.target.value)}
            className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="guid-speaker-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Speaker Name
          </label>
          <input
            id="guid-speaker-name"
            type="text"
            value={speakerName}
            onChange={(e) => setSpeakerName(e.target.value)}
            placeholder="e.g. P. Venkatesalu"
            className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="guid-speaker-designation" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Designation
          </label>
          <input
            id="guid-speaker-designation"
            type="text"
            value={speakerDesignation}
            onChange={(e) => setSpeakerDesignation(e.target.value)}
            placeholder="e.g. MD & CEO / CFO"
            className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div>
          <label htmlFor="guid-src-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Source Type
          </label>
          <select
            id="guid-src-type"
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value as GuidanceSourceType)}
            className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {SOURCE_TYPE_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {GUIDANCE_SOURCE_LABELS[st]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="guid-url" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Source URL (Optional)
          </label>
          <input
            id="guid-url"
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://..."
            className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div>
          <label htmlFor="guid-src-title" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Source Title
          </label>
          <input
            id="guid-src-title"
            type="text"
            value={sourceTitle}
            onChange={(e) => setSourceTitle(e.target.value)}
            placeholder="e.g. Q1 FY26 Earnings Call Transcript / Annual Report"
            className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label htmlFor="guid-quote" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Verbatim Management Statement
          </label>
          <input
            id="guid-quote"
            type="text"
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder="Exact statement from concall, presentation, report, or exchange filing..."
            className="w-full h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {drivers.length > 0 && (
        <div>
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Link Unit Drivers Feeding This Target:
          </div>
          <div className="flex flex-wrap gap-3">
            {drivers.map((drv) => {
              const checked = selectedDriverIds.includes(drv.id);
              return (
                <label
                  key={drv.id}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedDriverIds((prev) =>
                        checked ? prev.filter((id) => id !== drv.id) : [...prev, drv.id],
                      )
                    }
                    className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                  />
                  <span>
                    {drv.driverName} ({drv.guidedRangeText})
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Resolves to period end: {resolveGuidancePeriodDate(periodLabel || 'FY27E', frequency)}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="submit-guidance-range-btn"
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 rounded transition-colors cursor-pointer"
          >
            Save Guidance Range
          </button>
        </div>
      </div>
    </form>
  );
}
