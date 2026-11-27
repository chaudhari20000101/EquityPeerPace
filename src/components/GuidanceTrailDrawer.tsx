import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ExternalLink,
  Plus,
  X,
} from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceBasis,
  GuidanceDriverReference,
  GuidanceMetric,
  GuidancePeriodEntry,
  GuidanceRevisionDirection,
  GuidanceRevisionSnapshot,
  GuidanceSourceType,
  GuidanceValueType,
  GuidanceVerdict,
} from '../types/financial.ts';
import {
  GUIDANCE_SOURCE_LABELS,
  evaluateEntryPromiseVsDelivery,
  formatSpeakerAttribution,
  getGuidanceMetricLabel,
  getGuidanceSourceLabel,
  isLowerBetterMetric,
  normalizeGuidanceRange,
  parseQualitativeGuidancePhrase,
  recomputeRevisionDirections,
} from '../utils/guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatIndianNumber,
  formatPercent,
} from '../utils/formatters.ts';

interface GuidanceTrailDrawerProps {
  peer: CompanyPeerData;
  entry: GuidancePeriodEntry;
  allEntries: GuidancePeriodEntry[];
  linkedDrivers: GuidanceDriverReference[];
  onClose: () => void;
  onAppendRevision: (
    ticker: string,
    entryId: string,
    snapshot: Omit<GuidanceRevisionSnapshot, 'id' | 'direction'>,
  ) => void;
}

const SOURCE_TYPE_OPTIONS: GuidanceSourceType[] = [
  'concall',
  'ppt',
  'business_update',
  'quarterly_report',
  'annual_report',
  'filing',
  'analyst',
];

function formatRangeValue(val: number, valueType: GuidanceValueType): string {
  if (valueType === 'growth_pct') return formatPercent(val, 1, true);
  if (valueType === 'margin_pct') return formatPercent(val, 1);
  if (valueType === 'eps_inr') return formatCurrencyInr(val, 1);
  if (valueType === 'days') return `${formatIndianNumber(val, 0)} d`;
  return formatCrores(val, 0);
}

function formatAbsoluteByMetric(val: number, metric: GuidanceMetric): string {
  if (metric === 'opm' || metric === 'gross_npa' || metric === 'net_npa') {
    return formatPercent(val, 1);
  }
  if (metric === 'eps') return formatCurrencyInr(val, 1);
  if (metric === 'inventory_days') return `${formatIndianNumber(val, 0)} days`;
  return formatCrores(val, 0);
}

function directionMeta(
  dir: GuidanceRevisionDirection,
  metric: GuidanceMetric,
): {
  label: string;
  className: string;
  symbol: string;
} {
  const lowerBetter = isLowerBetterMetric(metric);
  switch (dir) {
    case 'raised':
      return {
        label: 'Raised',
        className: lowerBetter
          ? 'text-red-700 dark:text-red-400'
          : 'text-emerald-700 dark:text-emerald-400',
        symbol: '↑',
      };
    case 'lowered':
      return {
        label: 'Lowered',
        className: lowerBetter
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
        symbol: '↓',
      };
    case 'narrowed':
      return { label: 'Narrowed', className: 'text-blue-700 dark:text-blue-400', symbol: '↔' };
    case 'widened':
      return { label: 'Widened', className: 'text-amber-700 dark:text-amber-400', symbol: '↔' };
    case 'reiterated':
      return { label: 'Reiterated', className: 'text-slate-600 dark:text-slate-400', symbol: '→' };
    default:
      return { label: 'Initial', className: 'text-slate-500 dark:text-slate-400', symbol: '•' };
  }
}

function verdictMeta(verdict: GuidanceVerdict): { label: string; className: string } {
  switch (verdict) {
    case 'beat':
      return { label: 'Beat Guidance', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'in_range':
      return { label: 'Within Range', className: 'text-blue-700 dark:text-blue-400' };
    case 'missed':
      return { label: 'Missed Guidance', className: 'text-red-700 dark:text-red-400' };
    default:
      return { label: 'Forward Target', className: 'text-slate-600 dark:text-slate-400' };
  }
}

export function GuidanceTrailDrawer({
  peer,
  entry,
  allEntries,
  linkedDrivers,
  onClose,
  onAppendRevision,
}: GuidanceTrailDrawerProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [asOfQuarter, setAsOfQuarter] = useState('');
  const [reportedDate, setReportedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [revBasis, setRevBasis] = useState<GuidanceBasis>(entry.guidanceBasis ?? 'direct');
  const [revDerivationBasis, setRevDerivationBasis] = useState(entry.derivationBasis ?? '');
  const [rawPhrase, setRawPhrase] = useState('');
  const [lowStr, setLowStr] = useState(String(entry.currentRange.low));
  const [midStr, setMidStr] = useState(String(entry.currentRange.mid));
  const [highStr, setHighStr] = useState(String(entry.currentRange.high));
  const [speakerName, setSpeakerName] = useState('');
  const [speakerDesignation, setSpeakerDesignation] = useState('');
  const [sourceType, setSourceType] = useState<GuidanceSourceType>('concall');
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [quote, setQuote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const orderedRevs = recomputeRevisionDirections(entry.revisions);
  const evalResult = evaluateEntryPromiseVsDelivery(peer, entry, allEntries);
  const vMeta = verdictMeta(evalResult.verdict);
  const isEstimatedEntry = entry.guidanceBasis === 'estimated';

  const handlePhraseChange = (text: string) => {
    setRawPhrase(text);
    const parsed = parseQualitativeGuidancePhrase(text);
    if (parsed) {
      setLowStr(String(parsed.low));
      setMidStr(String(parsed.mid));
      setHighStr(String(parsed.high));
    }
  };

  const handleSubmitRevision = (e: FormEvent) => {
    e.preventDefault();
    const lowNum = Number.parseFloat(lowStr);
    const highNum = Number.parseFloat(highStr);
    const midNum = midStr.trim() ? Number.parseFloat(midStr) : null;

    if (!asOfQuarter.trim()) {
      setFormError('Enter the reporting quarter (e.g., Q2 FY26).');
      return;
    }
    if (!Number.isFinite(lowNum) || !Number.isFinite(highNum)) {
      setFormError('Enter valid numeric Low and High bounds (or a recognized phrase).');
      return;
    }
    if (revBasis === 'estimated' && !revDerivationBasis.trim()) {
      setFormError('Explain how this estimated revision was derived in Derivation Basis.');
      return;
    }

    const norm = normalizeGuidanceRange(lowNum, highNum, midNum, rawPhrase.trim() || undefined);
    const cleanUrl = sourceUrl.trim();
    const safeUrl =
      cleanUrl && /^https?:\/\//i.test(cleanUrl) ? cleanUrl : undefined;
    const formattedSpeaker = formatSpeakerAttribution(
      undefined,
      speakerName,
      speakerDesignation,
    );

    onAppendRevision(peer.ticker, entry.id, {
      asOfQuarter: asOfQuarter.trim(),
      reportedDate: reportedDate || new Date().toISOString().slice(0, 10),
      low: norm.low,
      mid: norm.mid,
      high: norm.high,
      ...(norm.rawPhrase ? { rawPhrase: norm.rawPhrase } : {}),
      guidanceBasis: revBasis,
      ...(revDerivationBasis.trim() ? { derivationBasis: revDerivationBasis.trim() } : {}),
      speaker: formattedSpeaker,
      ...(speakerName.trim() ? { speakerName: speakerName.trim() } : {}),
      ...(speakerDesignation.trim()
        ? { speakerDesignation: speakerDesignation.trim() }
        : {}),
      sourceType,
      sourceTitle:
        sourceTitle.trim() || `${asOfQuarter.trim()} ${GUIDANCE_SOURCE_LABELS[sourceType]}`,
      ...(safeUrl ? { sourceUrl: safeUrl } : {}),
      quote:
        quote.trim() ||
        norm.rawPhrase ||
        `${asOfQuarter.trim()}: Updated ${entry.periodLabel} target to ${norm.low}–${norm.high}`,
    });

    setFormError(null);
    setAsOfQuarter('');
    setRawPhrase('');
    setRevDerivationBasis('');
    setSpeakerName('');
    setSpeakerDesignation('');
    setSourceTitle('');
    setSourceUrl('');
    setQuote('');
    setShowAddForm(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 dark:bg-slate-950/70"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="guidance-trail-drawer-title"
        data-testid="guidance-trail-drawer"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50 dark:bg-slate-800/60">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-slate-600 dark:text-slate-400">
              <span className="font-bold text-slate-900 dark:text-slate-100">{peer.ticker}</span>
              <span aria-hidden="true">·</span>
              <span>{getGuidanceMetricLabel(entry.metric)}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-sans font-semibold ${vMeta.className}`}>
                {vMeta.label}
              </span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="drawer-guidance-basis"
                className={`font-sans font-semibold ${
                  isEstimatedEntry
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {isEstimatedEntry ? 'Estimated / Derived' : 'Direct Guidance'}
              </span>
            </div>
            <h2
              id="guidance-trail-drawer-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5"
            >
              {entry.periodLabel} Guidance Revision Trail
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close revision trail panel"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 rounded cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Active Guidance Range & Promise vs. Delivery Summary */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-md p-4 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Current Active Guidance Range
              </span>
              {entry.currentRange.rawPhrase && (
                <span className="text-xs text-slate-500 dark:text-slate-400 italic truncate max-w-[230px]">
                  “{entry.currentRange.rawPhrase}”
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">Low</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatRangeValue(entry.currentRange.low, entry.valueType)}
                </div>
                {evalResult.resolvedRange && entry.valueType === 'growth_pct' && (
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {formatAbsoluteByMetric(evalResult.resolvedRange.low, entry.metric)}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] text-blue-700 dark:text-blue-400 font-medium">Mid</div>
                <div className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatRangeValue(entry.currentRange.mid, entry.valueType)}
                </div>
                {evalResult.resolvedRange && entry.valueType === 'growth_pct' && (
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {formatAbsoluteByMetric(evalResult.resolvedRange.mid, entry.metric)}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">High</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatRangeValue(entry.currentRange.high, entry.valueType)}
                </div>
                {evalResult.resolvedRange && entry.valueType === 'growth_pct' && (
                  <div className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                    {formatAbsoluteByMetric(evalResult.resolvedRange.high, entry.metric)}
                  </div>
                )}
              </div>
            </div>

            {evalResult.actual !== null && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">
                  Reported Screener Actual ({entry.periodLabel})
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatAbsoluteByMetric(evalResult.actual, entry.metric)}
                  {evalResult.variancePct !== null && (
                    <span className={`ml-2 font-medium ${vMeta.className}`}>
                      ({formatPercent(evalResult.variancePct, 1, true)} vs Mid)
                    </span>
                  )}
                </span>
              </div>
            )}

            {entry.derivationBasis && (
              <div
                data-testid="drawer-derivation-basis"
                className="pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-amber-900 dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/30 -mx-4 -mb-4 px-4 py-2.5 rounded-b-md"
              >
                <span className="font-semibold">Derivation Basis: </span>
                <span className="leading-relaxed">{entry.derivationBasis}</span>
              </div>
            )}
          </div>

          {/* Chronological Q1 -> Q4 Revision Trail */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Chronological Revision Trail ({orderedRevs.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Tracks raises, reiterations, or cuts to this exact {entry.periodLabel} target across calls
                </p>
              </div>
              <button
                type="button"
                data-testid="drawer-toggle-add-revision"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded transition-colors cursor-pointer whitespace-nowrap"
              >
                {showAddForm ? (
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{showAddForm ? 'Cancel' : 'Append Revision'}</span>
              </button>
            </div>

            {showAddForm && (
              <form
                onSubmit={handleSubmitRevision}
                data-testid="drawer-append-revision-form"
                className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-3"
              >
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Record Quarterly Revision for {entry.periodLabel}
                </div>

                {formError && (
                  <div role="alert" className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded px-2.5 py-1.5">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="rev-asof" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      As-Of Quarter *
                    </label>
                    <input
                      id="rev-asof"
                      type="text"
                      value={asOfQuarter}
                      onChange={(e) => setAsOfQuarter(e.target.value)}
                      placeholder="e.g. Q2 FY26"
                      className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="rev-date" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Call / Filing Date
                    </label>
                    <input
                      id="rev-date"
                      type="date"
                      value={reportedDate}
                      onChange={(e) => setReportedDate(e.target.value)}
                      className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="rev-phrase" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Verbatim Phrase (auto-fills Low / Mid / High)
                  </label>
                  <input
                    id="rev-phrase"
                    type="text"
                    value={rawPhrase}
                    onChange={(e) => handlePhraseChange(e.target.value)}
                    placeholder='e.g. "24-28%" or "high teens" or "low double-digit"'
                    className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label htmlFor="rev-low" className="block text-[11px] font-medium text-amber-800 dark:text-amber-400 mb-1">
                      Low *
                    </label>
                    <input
                      id="rev-low"
                      type="number"
                      step="0.1"
                      value={lowStr}
                      onChange={(e) => setLowStr(e.target.value)}
                      className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="rev-mid" className="block text-[11px] font-medium text-blue-800 dark:text-blue-400 mb-1">
                      Mid
                    </label>
                    <input
                      id="rev-mid"
                      type="number"
                      step="0.1"
                      value={midStr}
                      onChange={(e) => setMidStr(e.target.value)}
                      placeholder="Auto"
                      className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="rev-high" className="block text-[11px] font-medium text-emerald-800 dark:text-emerald-400 mb-1">
                      High *
                    </label>
                    <input
                      id="rev-high"
                      type="number"
                      step="0.1"
                      value={highStr}
                      onChange={(e) => setHighStr(e.target.value)}
                      className="w-full h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Basis
                    </div>
                    <div className="inline-flex w-full p-0.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded">
                      <button
                        type="button"
                        onClick={() => setRevBasis('direct')}
                        className={`flex-1 h-7 text-[11px] font-semibold rounded cursor-pointer ${
                          revBasis === 'direct'
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Direct
                      </button>
                      <button
                        type="button"
                        onClick={() => setRevBasis('estimated')}
                        className={`flex-1 h-7 text-[11px] font-semibold rounded cursor-pointer ${
                          revBasis === 'estimated'
                            ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Estimated
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="rev-source-type" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Source Type
                    </label>
                    <select
                      id="rev-source-type"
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
                </div>

                {revBasis === 'estimated' && (
                  <div>
                    <label htmlFor="rev-derivation" className="block text-[11px] font-semibold text-amber-800 dark:text-amber-300 mb-1">
                      Derivation Basis *
                    </label>
                    <input
                      id="rev-derivation"
                      type="text"
                      value={revDerivationBasis}
                      onChange={(e) => setRevDerivationBasis(e.target.value)}
                      placeholder="Explain how this revised range was derived..."
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-amber-400 dark:border-amber-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="rev-speaker-name" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Speaker Name
                    </label>
                    <input
                      id="rev-speaker-name"
                      type="text"
                      value={speakerName}
                      onChange={(e) => setSpeakerName(e.target.value)}
                      placeholder="e.g. P. Venkatesalu"
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="rev-speaker-designation" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Designation
                    </label>
                    <input
                      id="rev-speaker-designation"
                      type="text"
                      value={speakerDesignation}
                      onChange={(e) => setSpeakerDesignation(e.target.value)}
                      placeholder="e.g. MD & CEO / CFO"
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="rev-source-title" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Source Title
                    </label>
                    <input
                      id="rev-source-title"
                      type="text"
                      value={sourceTitle}
                      onChange={(e) => setSourceTitle(e.target.value)}
                      placeholder="e.g. Q2 FY26 Concall Transcript"
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="rev-url" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Source URL (Optional)
                    </label>
                    <input
                      id="rev-url"
                      type="url"
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="rev-quote" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Verbatim Quote / Context
                  </label>
                  <textarea
                    id="rev-quote"
                    rows={2}
                    value={quote}
                    onChange={(e) => setQuote(e.target.value)}
                    placeholder="What management explicitly stated on the call..."
                    className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="drawer-submit-revision"
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 rounded transition-colors cursor-pointer"
                  >
                    Save Revision
                  </button>
                </div>
              </form>
            )}

            <ol className="space-y-2.5" data-testid="drawer-revision-list">
              {orderedRevs.map((rev, idx) => {
                const dMeta = directionMeta(rev.direction, entry.metric);
                const DirIcon =
                  rev.direction === 'raised'
                    ? ArrowUpRight
                    : rev.direction === 'lowered'
                      ? ArrowDownRight
                      : ArrowRight;
                const revSpeakerText = formatSpeakerAttribution(
                  rev.speaker,
                  rev.speakerName,
                  rev.speakerDesignation,
                );
                const revIsEstimated = rev.guidanceBasis === 'estimated';

                return (
                  <li
                    key={rev.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-md p-3.5 bg-white dark:bg-slate-900 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {rev.asOfQuarter}
                        </span>
                        <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {rev.reportedDate}
                        </span>
                        {revIsEstimated && (
                          <>
                            <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                              Estimated
                            </span>
                          </>
                        )}
                      </div>

                      <span
                        className={`inline-flex items-center gap-0.5 text-xs font-semibold ${dMeta.className}`}
                      >
                        <DirIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {idx === 0 && rev.direction === 'initial' ? 'Initial' : dMeta.label}
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatRangeValue(rev.low, entry.valueType)} –{' '}
                        {formatRangeValue(rev.high, entry.valueType)}
                        <span className="text-slate-500 dark:text-slate-400 font-normal ml-1.5">
                          (Mid {formatRangeValue(rev.mid, entry.valueType)})
                        </span>
                      </span>
                      {rev.rawPhrase && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                          “{rev.rawPhrase}”
                        </span>
                      )}
                    </div>

                    {rev.quote && (
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {rev.quote}
                      </p>
                    )}

                    {rev.derivationBasis && (
                      <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                        <span className="font-semibold">Basis: </span>
                        {rev.derivationBasis}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {revSpeakerText}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{getGuidanceSourceLabel(rev.sourceType)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[200px]">{rev.sourceTitle}</span>
                      {rev.sourceUrl && (
                        <a
                          href={rev.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-blue-700 dark:text-blue-400 hover:underline ml-auto"
                        >
                          <span>Source</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Linked Unit Drivers & Attribution */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Linked Unit Drivers &amp; Attribution ({linkedDrivers.length})
            </h3>
            {linkedDrivers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                No operational unit drivers are linked to this target yet. Add drivers (store
                additions, SSSG %, capex, asset turn, deal TCV, NIM %) in the Unit Drivers tab to
                document how this guidance was derived.
              </p>
            ) : (
              <div className="space-y-2">
                {linkedDrivers.map((drv) => (
                  <div
                    key={drv.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-md p-3 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{drv.driverName}</span>
                      <span className="font-mono font-semibold text-blue-800 dark:text-blue-400">
                        {drv.guidedRangeText}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {drv.derivationNote}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {formatSpeakerAttribution(
                          drv.speaker,
                          drv.speakerName,
                          drv.speakerDesignation,
                        )}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{getGuidanceSourceLabel(drv.sourceType)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{drv.sourceDate}</span>
                      {drv.sourceUrl && (
                        <a
                          href={drv.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-blue-700 dark:text-blue-400 hover:underline ml-auto"
                        >
                          <span>Filing</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
