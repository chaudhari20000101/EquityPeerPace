import { memo } from 'react';
import { Check } from 'lucide-react';
import type { CompanyPeerData, ScreenerMarketCompany } from '../../types/financial.ts';
import { formatFetchDateShort } from '../../utils/localWorkspaceDb.ts';
import { formatCrCompact, formatNum, formatPct } from './marketExplorerUtils.ts';

interface MarketCompanyRowProps {
  company: ScreenerMarketCompany;
  isSelected: boolean;
  cachedPeer?: CompanyPeerData;
  onToggleCompany: (company: ScreenerMarketCompany) => void;
}

export const MarketCompanyRow = memo(function MarketCompanyRow({
  company,
  isSelected,
  cachedPeer,
  onToggleCompany,
}: MarketCompanyRowProps) {
  const stickyRowBg = isSelected
    ? 'bg-blue-50 dark:bg-blue-950'
    : 'bg-white dark:bg-slate-900 group-hover/row:bg-slate-50 dark:group-hover/row:bg-slate-800/90';

  return (
    <tr
      tabIndex={0}
      aria-selected={isSelected}
      onClick={() => onToggleCompany(company)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggleCompany(company);
        }
      }}
      data-testid={`market-company-row-${company.ticker}`}
      className={`group/row cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
        isSelected
          ? 'bg-blue-50/70 dark:bg-blue-950/40'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
      }`}
    >
      <td className={`sticky left-0 z-10 px-2 py-2 sm:py-1.5 text-center transition-colors ${stickyRowBg}`}>
        <span
          className={`inline-flex items-center justify-center w-4 h-4 rounded-xs border transition-colors ${
            isSelected
              ? 'bg-blue-700 border-blue-700 text-white'
              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
          }`}
        >
          {isSelected && <Check className="w-3 h-3" aria-hidden="true" />}
        </span>
      </td>
      <td
        className={`sticky left-9 z-10 border-r border-slate-200/80 dark:border-slate-800 px-2.5 py-2 sm:py-1.5 max-w-[190px] transition-colors ${stickyRowBg}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
            {company.name}
          </span>
          {cachedPeer && (
            <span
              title={`Cached locally on ${formatFetchDateShort(cachedPeer.fetchedAt)}`}
              className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1 py-0.2 rounded-xs shrink-0"
            >
              Cached
            </span>
          )}
        </div>
        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
          {company.ticker}
          {company.isBseNumericCode ? ' · BSE' : ''}
        </div>
      </td>
      <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
        {formatNum(company.cmp, 1)}
      </td>
      <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
        {formatNum(company.pe, 1)}
      </td>
      <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
        {formatCrCompact(company.marketCapCr)}
      </td>
      <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
        {formatCrCompact(company.salesQtrCr)}
      </td>
      <td
        className={`px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums ${
          company.qtrSalesVarPct !== null && company.qtrSalesVarPct > 0
            ? 'text-emerald-700 dark:text-emerald-400'
            : company.qtrSalesVarPct !== null && company.qtrSalesVarPct < 0
              ? 'text-red-700 dark:text-red-400'
              : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {formatPct(company.qtrSalesVarPct)}
      </td>
      <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
        {formatCrCompact(company.npQtrCr)}
      </td>
      <td
        className={`px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums ${
          company.qtrProfitVarPct !== null && company.qtrProfitVarPct > 0
            ? 'text-emerald-700 dark:text-emerald-400'
            : company.qtrProfitVarPct !== null && company.qtrProfitVarPct < 0
              ? 'text-red-700 dark:text-red-400'
              : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {formatPct(company.qtrProfitVarPct)}
      </td>
      <td className="px-1.5 py-2 sm:py-1.5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
        {company.rocePct !== null ? `${company.rocePct.toFixed(1)}%` : '—'}
      </td>
    </tr>
  );
});
