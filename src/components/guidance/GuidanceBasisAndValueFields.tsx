interface GuidanceBasisAndValueFieldsProps {
  guidanceBasis: 'direct' | 'estimated';
  derivationBasis: string;
  rawPhrase: string;
  lowStr: string;
  midStr: string;
  highStr: string;
  onGuidanceBasisChange: (next: 'direct' | 'estimated') => void;
  onDerivationBasisChange: (val: string) => void;
  onPhraseInputChange: (val: string) => void;
  onLowChange: (val: string) => void;
  onMidChange: (val: string) => void;
  onHighChange: (val: string) => void;
}

export function GuidanceBasisAndValueFields({
  guidanceBasis,
  derivationBasis,
  rawPhrase,
  lowStr,
  midStr,
  highStr,
  onGuidanceBasisChange,
  onDerivationBasisChange,
  onPhraseInputChange,
  onLowChange,
  onMidChange,
  onHighChange,
}: GuidanceBasisAndValueFieldsProps) {
  return (
    <>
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
              onClick={() => onGuidanceBasisChange('direct')}
              className={`flex-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 text-xs font-semibold rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer ${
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
              onClick={() => onGuidanceBasisChange('estimated')}
              className={`flex-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 text-xs font-semibold rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer ${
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
            onChange={(e) => onDerivationBasisChange(e.target.value)}
            placeholder="How this range was derived (e.g. 220 stores × ₹14k/sqft + 15.5% OPM -> implied PAT/EBITDA)"
            className={`w-full h-9 sm:h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600 ${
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
            onChange={(e) => onPhraseInputChange(e.target.value)}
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
            value={lowStr}
            onChange={(e) => onLowChange(e.target.value)}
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
            value={midStr}
            onChange={(e) => onMidChange(e.target.value)}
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
            value={highStr}
            onChange={(e) => onHighChange(e.target.value)}
            placeholder="High"
            className="w-full h-9 sm:h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>
    </>
  );
}
