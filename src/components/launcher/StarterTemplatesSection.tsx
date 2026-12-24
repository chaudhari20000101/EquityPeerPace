import { DownloadCloud, MessageSquarePlus, Play } from 'lucide-react';
import type {
  CompanyPeerData,
  PeerFetchProgressState,
  PeerListVisibility,
  SavedPeerList,
} from '../../types/financial.ts';
import { PEER_PRESETS } from '../PeerBasketBar.tsx';

interface StarterTemplatesSectionProps {
  savedPeerLists: SavedPeerList[];
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  isAdminAuthenticated: boolean;
  fetchProgress?: PeerFetchProgressState;
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    label?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onFetchPeerList?: (params: {
    tickers: string[];
    listId?: string | null;
    listName?: string | null;
  }) => void;
  onRequestStockFetch?: (ticker?: string) => void;
  onCreatePeerList: (input: {
    name: string;
    tickers: string[];
    sectorTag?: string;
    notes?: string;
    visibility?: PeerListVisibility;
  }) => SavedPeerList | null;
}

export function StarterTemplatesSection({
  savedPeerLists,
  cachedPeersByTicker,
  isAdminAuthenticated,
  fetchProgress,
  onOpenStudyList,
  onFetchPeerList,
  onRequestStockFetch,
  onCreatePeerList,
}: StarterTemplatesSectionProps) {
  return (
    <section className="space-y-3" aria-labelledby="starter-templates-heading">
      <div>
        <h2
          id="starter-templates-heading"
          className="font-display text-sm font-bold text-slate-800 dark:text-slate-200"
        >
          Starter Sector Templates
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Optional curated peer groups — never fetched until you click Load or Save to your lists.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PEER_PRESETS.map((preset) => {
          const cachedCount = preset.tickers.filter((t) => Boolean(cachedPeersByTicker[t])).length;
          const missingCount = preset.tickers.length - cachedCount;
          const alreadySaved = savedPeerLists.some(
            (l) => l.name.toLowerCase() === preset.label.toLowerCase(),
          );

          return (
            <div
              key={preset.id}
              data-testid={`starter-template-${preset.id}`}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {preset.label}
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {cachedCount}/{preset.tickers.length} cached
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                  {preset.tickers.join(' · ')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {missingCount === 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenStudyList({
                        tickers: preset.tickers,
                        listId: null,
                        label: preset.label,
                        mode: 'cached-only',
                      })
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                  >
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Open</span>
                  </button>
                ) : isAdminAuthenticated ? (
                  <button
                    type="button"
                    disabled={Boolean(fetchProgress?.active)}
                    onClick={() => {
                      if (onFetchPeerList) {
                        onFetchPeerList({
                          tickers: preset.tickers,
                          listId: `preset-${preset.id}`,
                          listName: preset.label,
                        });
                      } else {
                        onOpenStudyList({
                          tickers: preset.tickers,
                          listId: null,
                          label: preset.label,
                          mode: 'fetch-missing',
                        });
                      }
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-50 rounded cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                  >
                    <DownloadCloud className="w-3 h-3" aria-hidden="true" />
                    <span>Fetch</span>
                  </button>
                ) : cachedCount > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenStudyList({
                          tickers: preset.tickers,
                          listId: null,
                          label: preset.label,
                          mode: 'cached-only',
                        })
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      <span>Open ({cachedCount})</span>
                    </button>
                    {onRequestStockFetch && (
                      <button
                        type="button"
                        onClick={() => {
                          const firstMissing = preset.tickers.find((t) => !cachedPeersByTicker[t]);
                          onRequestStockFetch(firstMissing);
                        }}
                        title="Sign in to request Admin fetch for missing stocks in this template"
                        className="inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-medium text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-950 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                      >
                        <MessageSquarePlus className="w-3 h-3" aria-hidden="true" />
                        <span>Request</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (onRequestStockFetch) {
                        onRequestStockFetch(preset.tickers[0]);
                      } else {
                        onOpenStudyList({
                          tickers: preset.tickers,
                          listId: null,
                          label: preset.label,
                          mode: 'fetch-missing',
                        });
                      }
                    }}
                    title="Request Admin to fetch these stocks (sign-in required)"
                    className="flex-1 inline-flex items-center justify-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                  >
                    <MessageSquarePlus className="w-3 h-3" aria-hidden="true" />
                    <span>Request Fetch</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={alreadySaved}
                  onClick={() =>
                    onCreatePeerList({
                      name: preset.label,
                      tickers: preset.tickers,
                      sectorTag: preset.label,
                      visibility: 'public',
                    })
                  }
                  title={
                    alreadySaved
                      ? 'Already in your Saved Peer Lists'
                      : 'Save to your Peer Lists without fetching'
                  }
                  className="min-h-[36px] sm:min-h-0 sm:h-7 px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
                >
                  {alreadySaved ? 'Saved' : 'Save List'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
