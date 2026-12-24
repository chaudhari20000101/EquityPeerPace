import { useState, type FormEvent } from 'react';
import type {
  GuidanceBasis,
  GuidancePeriodEntry,
  GuidanceRevisionSnapshot,
  GuidanceSourceType,
} from '../../types/financial.ts';
import {
  GUIDANCE_SOURCE_LABELS,
  formatSpeakerAttribution,
  normalizeGuidanceRange,
  parseQualitativeGuidancePhrase,
} from '../../utils/guidance.ts';
import { GuidanceRevisionAttributionFields } from './GuidanceRevisionAttributionFields.tsx';

interface GuidanceRevisionFormProps {
  ticker: string;
  entry: GuidancePeriodEntry;
  onCancel: () => void;
  onAppendRevision: (
    ticker: string,
    entryId: string,
    snapshot: Omit<GuidanceRevisionSnapshot, 'id' | 'direction'>,
  ) => void;
}

export function GuidanceRevisionForm({
  ticker,
  entry,
  onCancel,
  onAppendRevision,
}: GuidanceRevisionFormProps) {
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

  const handlePhraseChange = (text: string) => {
    setRawPhrase(text);
    const parsed = parseQualitativeGuidancePhrase(text);
    if (parsed) {
      setLowStr(String(parsed.low));
      setMidStr(String(parsed.mid));
      setHighStr(String(parsed.high));
    }
  };

  const handleSubmit = (e: FormEvent) => {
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
    const safeUrl = cleanUrl && /^https?:\/\//i.test(cleanUrl) ? cleanUrl : undefined;
    const formattedSpeaker = formatSpeakerAttribution(undefined, speakerName, speakerDesignation);

    onAppendRevision(ticker, entry.id, {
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
      ...(speakerDesignation.trim() ? { speakerDesignation: speakerDesignation.trim() } : {}),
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
    onCancel();
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="drawer-append-revision-form"
      className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-md space-y-3"
    >
      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
        Record Quarterly Revision for {entry.periodLabel}
      </div>

      {formError && (
        <div
          role="alert"
          className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/80 rounded px-2.5 py-1.5"
        >
          {formError}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="rev-asof"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            As-Of Quarter *
          </label>
          <input
            id="rev-asof"
            type="text"
            value={asOfQuarter}
            onChange={(e) => setAsOfQuarter(e.target.value)}
            placeholder="e.g. Q2 FY26"
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label
            htmlFor="rev-date"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Call / Filing Date
          </label>
          <input
            id="rev-date"
            type="date"
            value={reportedDate}
            onChange={(e) => setReportedDate(e.target.value)}
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="rev-phrase"
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Verbatim Phrase (auto-fills Low / Mid / High)
        </label>
        <input
          id="rev-phrase"
          type="text"
          value={rawPhrase}
          onChange={(e) => handlePhraseChange(e.target.value)}
          placeholder='e.g. "24-28%" or "high teens" or "low double-digit"'
          className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label
            htmlFor="rev-low"
            className="block text-[11px] font-medium text-amber-800 dark:text-amber-400 mb-1"
          >
            Low *
          </label>
          <input
            id="rev-low"
            type="number"
            step="0.1"
            value={lowStr}
            onChange={(e) => setLowStr(e.target.value)}
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label
            htmlFor="rev-mid"
            className="block text-[11px] font-medium text-blue-800 dark:text-blue-400 mb-1"
          >
            Mid
          </label>
          <input
            id="rev-mid"
            type="number"
            step="0.1"
            value={midStr}
            onChange={(e) => setMidStr(e.target.value)}
            placeholder="Auto"
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div>
          <label
            htmlFor="rev-high"
            className="block text-[11px] font-medium text-emerald-800 dark:text-emerald-400 mb-1"
          >
            High *
          </label>
          <input
            id="rev-high"
            type="number"
            step="0.1"
            value={highStr}
            onChange={(e) => setHighStr(e.target.value)}
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      <GuidanceRevisionAttributionFields
        revBasis={revBasis}
        revDerivationBasis={revDerivationBasis}
        sourceType={sourceType}
        speakerName={speakerName}
        speakerDesignation={speakerDesignation}
        sourceTitle={sourceTitle}
        sourceUrl={sourceUrl}
        quote={quote}
        onChangeBasis={setRevBasis}
        onChangeDerivationBasis={setRevDerivationBasis}
        onChangeSourceType={setSourceType}
        onChangeSpeakerName={setSpeakerName}
        onChangeSpeakerDesignation={setSpeakerDesignation}
        onChangeSourceTitle={setSourceTitle}
        onChangeSourceUrl={setSourceUrl}
        onChangeQuote={setQuote}
      />

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 sm:h-8 px-3 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Cancel
        </button>
        <button
          type="submit"
          data-testid="drawer-submit-revision"
          className="h-9 sm:h-8 px-3 text-xs font-semibold text-white bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
        >
          Save Revision
        </button>
      </div>
    </form>
  );
}
