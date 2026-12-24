import { StickyNote } from 'lucide-react';
import type { CompanyPeerData } from '../../types/financial.ts';
import { getPeerColor } from '../../utils/formatters.ts';
import { getConvictionTone, type StockThesisNote } from '../../utils/researchThesis.ts';

interface PeerMatrixIdentityCellProps {
  peer: CompanyPeerData;
  index: number;
  isFocal: boolean;
  isDark: boolean;
  note: StockThesisNote | undefined;
  noteHasContent: boolean;
  onFocusPeer: (ticker: string) => void;
  onOpenNotesForTicker: (ticker: string) => void;
}

export function PeerMatrixIdentityCell({
  peer,
  index,
  isFocal,
  isDark,
  note,
  noteHasContent,
  onFocusPeer,
  onOpenNotesForTicker,
}: PeerMatrixIdentityCellProps) {
  return (
    <td
      className={`py-2.5 pl-4 pr-2.5 whitespace-nowrap ${
        isFocal ? 'border-l-2 border-l-blue-600 dark:border-l-blue-400 pl-3.5' : ''
      }`}
    >
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          aria-pressed={isFocal}
          onClick={() => onFocusPeer(peer.ticker)}
          className="inline-flex items-center gap-2 min-h-[36px] sm:min-h-0 text-left cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span
            className="w-2.5 h-2.5 rounded-xs shrink-0"
            style={{ backgroundColor: getPeerColor(index, isDark) }}
            aria-hidden="true"
          />
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
            {peer.ticker}
          </span>
          {note?.conviction && note.conviction !== 'None' && (
            <span
              title={`Conviction: ${note.conviction} (${note.stance})`}
              className={`px-1 py-0.5 text-[9px] font-semibold leading-none rounded border ${getConvictionTone(
                note.conviction,
              )}`}
            >
              {note.conviction === 'Watchlist' ? 'W' : note.conviction[0]}
            </span>
          )}
          <span className="text-slate-500 dark:text-slate-400 truncate max-w-[100px]">
            {peer.companyName}
          </span>
        </button>
        <button
          type="button"
          data-testid={`open-note-btn-${peer.ticker}`}
          onClick={(e) => {
            e.stopPropagation();
            onOpenNotesForTicker(peer.ticker);
          }}
          title={
            noteHasContent
              ? `View or edit notes for ${peer.ticker}`
              : `Add note for ${peer.ticker}`
          }
          aria-label={`Open notes for ${peer.ticker}`}
          className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 sm:p-0.5 rounded transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            noteHasContent
              ? 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60'
              : 'text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <StickyNote className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
        </button>
      </div>
    </td>
  );
}
