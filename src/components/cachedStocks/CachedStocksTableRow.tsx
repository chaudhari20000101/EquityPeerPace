import { Check } from 'lucide-react';
import type { CachedStockRow } from '../../utils/cachedStocksTable.ts';
import { formatCurrencyInr } from '../../utils/formatters.ts';
import { formatFetchDateShort } from '../../utils/localWorkspaceDb.ts';

interface CachedStocksTableRowProps {
  row: CachedStockRow;
  isPicked: boolean;
  onToggleTicker: (ticker: string) => void;
}

export function CachedStocksTableRow({
  row,
  isPicked,
  onToggleTicker,
}: CachedStocksTableRowProps) {
  const primaryIndustry = row.basicIndustries[0] ?? '';
  const extraIndustries = row.basicIndustries.length - 1;
  const primaryGroup = row.peerGroups[0] ?? '';
  const extraGroups = row.peerGroups.length - 1;

  return (
    <tr
      tabIndex={0}
      aria-selected={isPicked}
      onClick={() => onToggleTicker(row.ticker)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggleTicker(row.ticker);
        }
      }}
      data-testid={`cached-stock-row-${row.ticker}`}
      className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 ${
        isPicked
          ? 'bg-emerald-50/60 dark:bg-emerald-950/40'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
      }`}
    >
      <td className="px-2 py-1.5 text-center">
        <button
          type="button"
          role="checkbox"
          aria-checked={isPicked}
          aria-label={`Pick ${row.ticker} (${row.companyName})`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleTicker(row.ticker);
          }}
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 sm:w-5 sm:h-5 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <span
            className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border transition-colors ${
              isPicked
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
            }`}
          >
            {isPicked && <Check className="w-3 h-3" aria-hidden="true" />}
          </span>
        </button>
      </td>

      <td className="px-3 py-2 max-w-[240px]">
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 shrink-0">
            {row.ticker}
          </span>
          <span className="text-slate-500 dark:text-slate-400 truncate" title={row.companyName}>
            {row.companyName}
          </span>
        </div>
      </td>

      <td className="px-3 py-2 max-w-[210px]">
        {primaryIndustry ? (
          <div className="flex items-center gap-1 min-w-0" title={row.basicIndustry}>
            <span className="text-slate-700 dark:text-slate-300 truncate">{primaryIndustry}</span>
            {extraIndustries > 0 && (
              <span className="shrink-0 px-1 py-0.5 text-[10px] font-mono rounded-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                +{extraIndustries}
              </span>
            )}
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-600">—</span>
        )}
      </td>

      <td className="px-3 py-2 max-w-[230px]">
        {primaryGroup ? (
          <div className="flex items-center gap-1 min-w-0" title={row.peerGroup}>
            <span className="text-slate-800 dark:text-slate-200 truncate">{primaryGroup}</span>
            {extraGroups > 0 && (
              <span className="shrink-0 px-1 py-0.5 text-[10px] font-mono rounded-xs bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                +{extraGroups}
              </span>
            )}
          </div>
        ) : (
          <span className="text-slate-400 dark:text-slate-600">—</span>
        )}
      </td>

      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
        {row.cmp != null ? formatCurrencyInr(row.cmp, 0) : '—'}
      </td>

      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
        {row.marketCapCr != null
          ? row.marketCapCr.toLocaleString('en-IN', { maximumFractionDigits: 0 })
          : '—'}
      </td>

      <td className="px-3 py-2 text-right font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
        {row.latestQuarterLabel}
      </td>

      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
        {row.guidanceCount > 0 ? `${row.guidanceCount} entries` : '—'}
      </td>

      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
        {formatFetchDateShort(row.fetchedAt)}
      </td>
    </tr>
  );
}
