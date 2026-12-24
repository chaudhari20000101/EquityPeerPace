import type { FormEvent } from 'react';
import { Compass, FileSpreadsheet, LayoutGrid, Plus, Upload } from 'lucide-react';
import type { CompanyPeerData, SavedPeerList } from '../../types/financial.ts';
import type { PresetBasket } from '../PeerBasketBar.tsx';
import { StudyQuickSwitcher } from './StudyQuickSwitcher.tsx';

interface PeerBasketTopRowProps {
  inputVal: string;
  onInputChange: (val: string) => void;
  onSubmit: (e: FormEvent) => void;
  tickers: string[];
  peers: CompanyPeerData[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  savedPeerLists: SavedPeerList[];
  activeListId: string | null;
  activeSavedList: SavedPeerList | null;
  hasActiveStudy: boolean;
  isLauncherOpen: boolean;
  presets: PresetBasket[];
  onOpenImportHtml: (targetTicker?: string) => void;
  onOpenImportPriceCsv: (targetTicker?: string) => void;
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onToggleLauncher: () => void;
  onOpenScreenerMarket: (initialTickers?: string[]) => void;
}

export function PeerBasketTopRow({
  inputVal,
  onInputChange,
  onSubmit,
  tickers,
  peers,
  cachedPeersByTicker,
  savedPeerLists,
  activeListId,
  activeSavedList,
  hasActiveStudy,
  isLauncherOpen,
  presets,
  onOpenImportHtml,
  onOpenImportPriceCsv,
  onOpenStudyList,
  onToggleLauncher,
  onOpenScreenerMarket,
}: PeerBasketTopRowProps) {
  return (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
      <form onSubmit={onSubmit} className="flex flex-1 max-w-3xl items-center gap-2">
        <label htmlFor="ticker-input" className="sr-only">
          Enter Indian stock tickers
        </label>
        <input
          id="ticker-input"
          type="text"
          value={inputVal}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder="Add NSE tickers (e.g. TRENT, DMART)"
          className="flex-1 min-w-0 h-9 px-3 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-400 focus:border-blue-600 dark:focus:border-blue-400"
        />
        <button
          type="submit"
          disabled={!inputVal.trim()}
          className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white dark:text-slate-950 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Stock</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenImportHtml()}
          data-testid="open-import-html-btn"
          aria-label="Import Screener HTML"
          title="Upload one or more saved Screener.in HTML pages to import stock fundamentals"
          className="inline-flex items-center justify-center gap-1.5 min-w-[36px] h-9 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Import HTML</span>
        </button>
        {peers.length > 0 && (
          <button
            type="button"
            onClick={() => onOpenImportPriceCsv()}
            data-testid="open-import-csv-btn"
            aria-label="Import Price CSV"
            title="Upload a historical price CSV file for any stock in the active basket"
            className="inline-flex items-center justify-center gap-1.5 min-w-[36px] h-9 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Price CSV</span>
          </button>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <StudyQuickSwitcher
          savedPeerLists={savedPeerLists}
          cachedPeersByTicker={cachedPeersByTicker}
          activeListId={activeListId}
          activeSavedList={activeSavedList}
          hasActiveStudy={hasActiveStudy}
          presets={presets}
          onOpenStudyList={onOpenStudyList}
          onToggleLauncher={onToggleLauncher}
        />

        <button
          type="button"
          onClick={() => onOpenScreenerMarket(tickers.length > 0 ? tickers : undefined)}
          data-testid="open-screener-market-btn"
          className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Screener Market</span>
        </button>

        {hasActiveStudy && (
          <button
            type="button"
            onClick={onToggleLauncher}
            data-testid="toggle-study-launcher-btn"
            className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isLauncherOpen ? 'Back to Study' : 'All Peer Lists'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
