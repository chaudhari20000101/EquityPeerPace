import type { GuidanceBasis, GuidanceSourceType } from '../../types/financial.ts';
import { GUIDANCE_SOURCE_LABELS } from '../../utils/guidance.ts';
import { SOURCE_TYPE_OPTIONS } from './guidanceTrailHelpers.ts';

interface GuidanceRevisionAttributionFieldsProps {
  revBasis: GuidanceBasis;
  revDerivationBasis: string;
  sourceType: GuidanceSourceType;
  speakerName: string;
  speakerDesignation: string;
  sourceTitle: string;
  sourceUrl: string;
  quote: string;
  onChangeBasis: (basis: GuidanceBasis) => void;
  onChangeDerivationBasis: (val: string) => void;
  onChangeSourceType: (val: GuidanceSourceType) => void;
  onChangeSpeakerName: (val: string) => void;
  onChangeSpeakerDesignation: (val: string) => void;
  onChangeSourceTitle: (val: string) => void;
  onChangeSourceUrl: (val: string) => void;
  onChangeQuote: (val: string) => void;
}

const INPUT_CLASS =
  'w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600';

export function GuidanceRevisionAttributionFields({
  revBasis,
  revDerivationBasis,
  sourceType,
  speakerName,
  speakerDesignation,
  sourceTitle,
  sourceUrl,
  quote,
  onChangeBasis,
  onChangeDerivationBasis,
  onChangeSourceType,
  onChangeSpeakerName,
  onChangeSpeakerDesignation,
  onChangeSourceTitle,
  onChangeSourceUrl,
  onChangeQuote,
}: GuidanceRevisionAttributionFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <div className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Basis
          </div>
          <div className="inline-flex w-full p-0.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded">
            <button
              type="button"
              aria-pressed={revBasis === 'direct'}
              onClick={() => onChangeBasis('direct')}
              className={`flex-1 h-8 sm:h-7 text-[11px] font-semibold rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                revBasis === 'direct'
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Direct
            </button>
            <button
              type="button"
              aria-pressed={revBasis === 'estimated'}
              onClick={() => onChangeBasis('estimated')}
              className={`flex-1 h-8 sm:h-7 text-[11px] font-semibold rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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
          <label
            htmlFor="rev-source-type"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Source Type
          </label>
          <select
            id="rev-source-type"
            value={sourceType}
            onChange={(e) => onChangeSourceType(e.target.value as GuidanceSourceType)}
            className={INPUT_CLASS}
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
          <label
            htmlFor="rev-derivation"
            className="block text-[11px] font-semibold text-amber-800 dark:text-amber-300 mb-1"
          >
            Derivation Basis *
          </label>
          <input
            id="rev-derivation"
            type="text"
            value={revDerivationBasis}
            onChange={(e) => onChangeDerivationBasis(e.target.value)}
            placeholder="Explain how this revised range was derived..."
            className="w-full h-9 sm:h-8 px-2 text-xs bg-white dark:bg-slate-800 border border-amber-400 dark:border-amber-600 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="rev-speaker-name"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Speaker Name
          </label>
          <input
            id="rev-speaker-name"
            type="text"
            value={speakerName}
            onChange={(e) => onChangeSpeakerName(e.target.value)}
            placeholder="e.g. P. Venkatesalu"
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label
            htmlFor="rev-speaker-designation"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Designation
          </label>
          <input
            id="rev-speaker-designation"
            type="text"
            value={speakerDesignation}
            onChange={(e) => onChangeSpeakerDesignation(e.target.value)}
            placeholder="e.g. MD & CEO / CFO"
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="rev-source-title"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Source Title
          </label>
          <input
            id="rev-source-title"
            type="text"
            value={sourceTitle}
            onChange={(e) => onChangeSourceTitle(e.target.value)}
            placeholder="e.g. Q2 FY26 Concall Transcript"
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label
            htmlFor="rev-url"
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
          >
            Source URL (Optional)
          </label>
          <input
            id="rev-url"
            type="url"
            value={sourceUrl}
            onChange={(e) => onChangeSourceUrl(e.target.value)}
            placeholder="https://..."
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="rev-quote"
          className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
        >
          Verbatim Quote / Context
        </label>
        <textarea
          id="rev-quote"
          rows={2}
          value={quote}
          onChange={(e) => onChangeQuote(e.target.value)}
          placeholder="What management explicitly stated on the call..."
          className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>
    </>
  );
}
