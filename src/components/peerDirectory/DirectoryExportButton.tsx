import { useState } from 'react';
import { Check, Download } from 'lucide-react';
import type { PeerListWithStats } from '../../utils/peerListCatalog.ts';
import { triggerCsvDownload } from '../../utils/peerMatrixCsvExport.ts';
import { generatePeerDirectoryCsv } from '../../utils/screenerCsvExport.ts';

interface DirectoryExportButtonProps {
  items: PeerListWithStats[];
  mode: 'my' | 'public';
}

export function DirectoryExportButton({ items, mode }: DirectoryExportButtonProps) {
  const [exported, setExported] = useState(false);

  const handleExport = () => {
    if (items.length === 0) return;
    const csv = generatePeerDirectoryCsv(items);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(csv, `equitypeerpace-${mode}-watchlists-${stamp}.csv`);
    setExported(true);
    window.setTimeout(() => setExported(false), 2000);
  };

  return (
    <button
      type="button"
      onClick={handleExport}
      disabled={items.length === 0}
      data-testid="directory-export-csv-btn"
      title={`Export ${items.length} matching watchlists to CSV`}
      className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 sm:h-7 px-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 rounded cursor-pointer whitespace-nowrap disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
      {exported ? (
        <>
          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Exported</span>
        </>
      ) : (
        <>
          <Download className="w-3 h-3 text-slate-500" aria-hidden="true" />
          <span>Export CSV</span>
        </>
      )}
    </button>
  );
}
