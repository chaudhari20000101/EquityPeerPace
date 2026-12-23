import { X } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceDriverReference,
  GuidanceFrequency,
  GuidanceMetric,
  GuidanceValueType,
} from '../../types/financial.ts';
import {
  GUIDANCE_METRIC_META,
  normalizeHalfYearPeriodLabel,
  resolveGuidancePeriodDate,
} from '../../utils/guidance.ts';
import { useGuidanceEntryForm } from '../../hooks/useGuidanceEntryForm.ts';
import type { NewGuidanceEntryInput } from '../GuidanceSection.tsx';
import { GuidanceAttributionFields } from './GuidanceAttributionFields.tsx';
import { VALUE_TYPE_LABELS } from './guidanceDisplay.ts';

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
  const f = useGuidanceEntryForm({ activePeer, periodSuggestions, prefill, onSubmit });
  const halfYearPreview = normalizeHalfYearPeriodLabel(f.periodLabel);

  return (
    <form
      onSubmit={f.handleRangeSubmit}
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
          className="p-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {f.rangeFormError && (
        <div
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded px-3 py-2"
        >
          {f.rangeFormError}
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
            value={f.metric}
            onChange={(e) => f.handleMetricChange(e.target.value as GuidanceMetric)}
            className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            value={f.frequency}
            onChange={(e) => f.handleFrequencyChange(e.target.value as GuidanceFrequency)}
            className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            value={f.periodLabel}
            onChange={(e) => f.setPeriodLabel(e.target.value)}
            placeholder={f.frequency === 'quarterly' ? 'e.g. Sep 2025, Q2 FY26, or H1 FY26' : 'e.g. FY27E'}
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex flex-wrap gap-1.5 mt-1">
            {(f.frequency === 'quarterly'
              ? periodSuggestions.quarters
              : periodSuggestions.years
            ).map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => f.setPeriodLabel(suggestion)}
                className="text-[10px] font-mono text-blue-700 dark:text-blue-400 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
              >
                {suggestion}
              </button>
            ))}
          </div>
          {halfYearPreview && (
            <div className="text-[10px] text-amber-800 dark:text-amber-300 mt-0.5">
              Maps to ending quarter{' '}
              <strong className="font-mono">{halfYearPreview.normalizedLabel}</strong> as Estimated
            </div>
          )}
        </div>

        <div>
          <label htmlFor="guid-valtype" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Unit / Scale
          </label>
          <select
            id="guid-valtype"
            value={f.valueType}
            onChange={(e) => f.setValueType(e.target.value as GuidanceValueType)}
            className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {GUIDANCE_METRIC_META[f.metric].allowedValueTypes.map((vt) => (
              <option key={vt} value={vt}>
                {VALUE_TYPE_LABELS[vt]}
              </option>
            ))}
          </select>
        </div>
      </div>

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
              aria-pressed={f.guidanceBasis === 'direct'}
              onClick={() => f.setGuidanceBasis('direct')}
              className={`flex-1 h-8 sm:h-7 text-xs font-semibold rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
                f.guidanceBasis === 'direct'
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Direct
            </button>
            <button
              type="button"
              data-testid="guid-basis-estimated-btn"
              aria-pressed={f.guidanceBasis === 'estimated'}
              onClick={() => f.setGuidanceBasis('estimated')}
              className={`flex-1 h-8 sm:h-7 text-xs font-semibold rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer ${
                f.guidanceBasis === 'estimated'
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
              f.guidanceBasis === 'estimated'
                ? 'text-amber-800 dark:text-amber-300 font-semibold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Derivation Basis {f.guidanceBasis === 'estimated' ? '*' : '(Optional)'}
          </label>
          <input
            id="guid-derivation"
            data-testid="guid-derivation-input"
            type="text"
            value={f.derivationBasis}
            onChange={(e) => f.setDerivationBasis(e.target.value)}
            placeholder="How this range was derived (e.g. 220 stores × ₹14k/sqft + 15.5% OPM -> implied PAT/EBITDA)"
            className={`w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 ${
              f.guidanceBasis === 'estimated'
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
            value={f.rawPhrase}
            onChange={(e) => f.handlePhraseInputChange(e.target.value)}
            placeholder='e.g. "low double-digit" or "20-25%" or "mid-teens"'
            className="w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            value={f.lowStr}
            onChange={(e) => f.setLowStr(e.target.value)}
            placeholder="Low"
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            value={f.midStr}
            onChange={(e) => f.setMidStr(e.target.value)}
            placeholder="Auto"
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
            value={f.highStr}
            onChange={(e) => f.setHighStr(e.target.value)}
            placeholder="High"
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <GuidanceAttributionFields
        asOfQuarter={f.asOfQuarter}
        reportedDate={f.reportedDate}
        speakerName={f.speakerName}
        speakerDesignation={f.speakerDesignation}
        sourceType={f.sourceType}
        sourceUrl={f.sourceUrl}
        sourceTitle={f.sourceTitle}
        quote={f.quote}
        drivers={drivers}
        selectedDriverIds={f.selectedDriverIds}
        onAsOfQuarterChange={f.setAsOfQuarter}
        onReportedDateChange={f.setReportedDate}
        onSpeakerNameChange={f.setSpeakerName}
        onSpeakerDesignationChange={f.setSpeakerDesignation}
        onSourceTypeChange={f.setSourceType}
        onSourceUrlChange={f.setSourceUrl}
        onSourceTitleChange={f.setSourceTitle}
        onQuoteChange={f.setQuote}
        onToggleDriverId={f.toggleDriverId}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
          Resolves to period end: {resolveGuidancePeriodDate(f.periodLabel || 'FY27E', f.frequency)}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 sm:h-7 px-3 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="submit-guidance-range-btn"
            className="h-8 sm:h-7 px-3.5 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
          >
            Save Guidance Range
          </button>
        </div>
      </div>
    </form>
  );
}
