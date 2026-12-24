import type { FormEvent } from 'react';
import { EyeOff, Globe } from 'lucide-react';
import type { PeerListVisibility } from '../../types/financial.ts';

interface SaveBasketListFormProps {
  tickerCount: number;
  name: string;
  sector: string;
  visibility: PeerListVisibility;
  onNameChange: (val: string) => void;
  onSectorChange: (val: string) => void;
  onVisibilityChange: (val: PeerListVisibility) => void;
  onSubmit: (e: FormEvent) => void;
  onCancel: () => void;
}

export function SaveBasketListForm({
  tickerCount,
  name,
  sector,
  visibility,
  onNameChange,
  onSectorChange,
  onVisibilityChange,
  onSubmit,
  onCancel,
}: SaveBasketListFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-wrap items-center gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md text-xs"
    >
      <span className="font-semibold text-slate-700 dark:text-slate-200">
        Save {tickerCount} tickers as Peer List:
      </span>
      <input
        type="text"
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder="List name (e.g. Value Retail Core)"
        required
        className="h-9 sm:h-8 w-full sm:w-56 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
      />
      <input
        type="text"
        value={sector}
        onChange={(e) => onSectorChange(e.target.value)}
        placeholder="Optional sector tag"
        className="h-9 sm:h-8 w-full sm:w-44 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
      />
      <div
        className="inline-flex items-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden"
        role="group"
        aria-label="Peer list visibility"
      >
        <button
          type="button"
          aria-pressed={visibility === 'public'}
          onClick={() => onVisibilityChange('public')}
          className={`inline-flex items-center gap-1 h-9 sm:h-8 px-2.5 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
            visibility === 'public'
              ? 'bg-blue-700 text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Globe className="w-3 h-3" aria-hidden="true" />
          <span>Public</span>
        </button>
        <button
          type="button"
          aria-pressed={visibility === 'private'}
          onClick={() => onVisibilityChange('private')}
          className={`inline-flex items-center gap-1 h-9 sm:h-8 px-2.5 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
            visibility === 'private'
              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <EyeOff className="w-3 h-3" aria-hidden="true" />
          <span>Private</span>
        </button>
      </div>
      <button
        type="submit"
        disabled={!name.trim()}
        className="h-9 sm:h-8 px-3 font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
      >
        Save to DB
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="h-9 sm:h-8 px-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        Cancel
      </button>
    </form>
  );
}
