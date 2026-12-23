import { memo } from 'react';
import { StickyNote } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  GuidanceRevisionDirection,
} from '../../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
  getPeerColor,
} from '../../utils/formatters.ts';
import type { computePeerForwardValuation } from '../../utils/guidance.ts';
import { getLatestTtmBaseline } from '../../utils/valuation.ts';
import {
  formatHeatmapTooltip,
  formatOrdinalPercentile,
  getHeatmapCellStyle,
  type PeerHeatmapScores,
} from '../../utils/peerMatrixHeatmap.ts';
import {
  getConvictionTone,
  hasThesisContent,
  type StockThesisNote,
} from '../../utils/researchThesis.ts';

function renderDirectionSymbol(dir: GuidanceRevisionDirection | null): {
  symbol: string;
  className: string;
} | null {
  if (dir === 'raised') return { symbol: '↑', className: 'text-emerald-700 dark:text-emerald-400' };
  if (dir === 'lowered') return { symbol: '↓', className: 'text-red-700 dark:text-red-400' };
  if (dir === 'reiterated') return { symbol: '→', className: 'text-slate-500 dark:text-slate-400' };
  if (dir === 'narrowed' || dir === 'widened')
    return { symbol: '↔', className: 'text-blue-700 dark:text-blue-400' };
  return null;
}

interface PeerMatrixMetricRowProps {
  peer: CompanyPeerData;
  index: number;
  credibility: GuidanceCredibilitySummary | undefined;
  forwardValuation: ReturnType<typeof computePeerForwardValuation> | undefined;
  heatmap: PeerHeatmapScores | null;
  isFocal: boolean;
  isDark: boolean;
  note: StockThesisNote | undefined;
  onFocusPeer: (ticker: string) => void;
  onOpenNotesForTicker: (ticker: string) => void;
}

export const PeerMatrixMetricRow = memo(function PeerMatrixMetricRow({
  peer,
  index,
  credibility: cred,
  forwardValuation: fwd,
  heatmap: hm,
  isFocal,
  isDark,
  note,
  onFocusPeer,
  onOpenNotesForTicker,
}: PeerMatrixMetricRowProps) {
  const baseline = getLatestTtmBaseline(peer);
  const r = peer.screener.topRatios;

  const mktCapStyle = hm ? getHeatmapCellStyle(hm.marketCapCr) : null;
  const peStyle = hm ? getHeatmapCellStyle(hm.stockPE) : null;
  const trailingEvStyle = hm ? getHeatmapCellStyle(hm.trailingEvEbitda) : null;
  const fwdPeStyle = hm ? getHeatmapCellStyle(hm.forwardPE) : null;
  const fwdEvStyle = hm ? getHeatmapCellStyle(hm.forwardEvEbitda) : null;
  const salesStyle = hm ? getHeatmapCellStyle(hm.ttmSales) : null;
  const opmStyle = hm ? getHeatmapCellStyle(hm.ttmOpmPct) : null;
  const patStyle = hm ? getHeatmapCellStyle(hm.ttmPat) : null;
  const roceRoeStyle = hm ? getHeatmapCellStyle(hm.roceRoeCombined) : null;
  const guidedSalesStyle = hm ? getHeatmapCellStyle(hm.guidedSalesMid) : null;
  const credibilityStyle = hm ? getHeatmapCellStyle(hm.credibilityHitRate) : null;

  let roceRoeTitle: string | undefined;
  if (hm && hm.roceRoeCombined != null) {
    const parts: string[] = [];
    if (hm.rocePct != null) parts.push(`ROCE: ${formatOrdinalPercentile(hm.rocePct)} pct`);
    if (hm.roePct != null) parts.push(`ROE: ${formatOrdinalPercentile(hm.roePct)} pct`);
    roceRoeTitle = parts.join(' · ');
  }

  const fwdPeRangeText = fwd?.forwardPe
    ? `${fwd.horizonLabel ?? 'Fwd'}: ${formatMultiple(fwd.forwardPe.low, 1)}–${formatMultiple(fwd.forwardPe.high, 1)}`
    : undefined;
  const fwdPeTooltip =
    hm && hm.forwardPE != null
      ? [formatHeatmapTooltip('Forward P/E', hm.forwardPE, 'lower'), fwdPeRangeText]
          .filter(Boolean)
          .join(' · ')
      : fwdPeRangeText;

  const fwdEvRangeText = fwd?.forwardEvEbitda
    ? `${fwd.horizonLabel ?? 'Fwd'}: ${formatMultiple(fwd.forwardEvEbitda.low, 1)}–${formatMultiple(fwd.forwardEvEbitda.high, 1)}`
    : undefined;
  const fwdEvTooltip =
    hm && hm.forwardEvEbitda != null
      ? [formatHeatmapTooltip('Forward EV/EBITDA', hm.forwardEvEbitda, 'lower'), fwdEvRangeText]
          .filter(Boolean)
          .join(' · ')
      : fwdEvRangeText;

  const salesRange = cred?.latestSalesGrowthRange ?? null;
  const salesArrow = renderDirectionSymbol(cred?.latestSalesDirection ?? null);
  let guidedSalesText = '—';
  if (salesRange) {
    guidedSalesText =
      Math.abs(salesRange.high - salesRange.low) > 0.05
        ? `${formatPercent(salesRange.low, 1, true)} – ${formatPercent(salesRange.high, 1, true)}`
        : formatPercent(salesRange.mid, 1, true);
  }

  const metCount = (cred?.beatCount ?? 0) + (cred?.inRangeCount ?? 0);
  const styleColor =
    cred?.managementStyle === 'Conservative'
      ? 'text-emerald-700 dark:text-emerald-400'
      : cred?.managementStyle === 'Accurate'
        ? 'text-blue-700 dark:text-blue-400'
        : cred?.managementStyle === 'Aggressive'
          ? 'text-red-700 dark:text-red-400'
          : 'text-slate-600 dark:text-slate-400';

  const noteHasContent = Boolean(note && hasThesisContent(note));

  return (
    <tr
      className={`transition-colors ${
        isFocal
          ? 'bg-blue-50/50 dark:bg-blue-950/40'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
      }`}
    >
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
            className="inline-flex items-center gap-2 text-left cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
            className={`p-1 sm:p-0.5 rounded transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              noteHasContent
                ? 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60'
                : 'text-slate-300 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
          </button>
        </div>
      </td>
      <td
        data-heatmap-tier={mktCapStyle?.tier}
        title={hm ? formatHeatmapTooltip('Market Cap', hm.marketCapCr) : undefined}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          mktCapStyle ? mktCapStyle.className : 'text-slate-800 dark:text-slate-200'
        }`}
      >
        {formatCrores(r.marketCapCr, 0)}
      </td>
      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
        {formatCurrencyInr(peer.latestPrice ?? r.currentPrice, 1)}
      </td>
      <td
        data-heatmap-tier={peStyle?.tier}
        title={hm ? formatHeatmapTooltip('P/E', hm.stockPE, 'lower') : undefined}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          peStyle ? peStyle.className : 'text-slate-800 dark:text-slate-200'
        }`}
      >
        {formatMultiple(r.stockPE, 1)}
      </td>
      <td
        data-heatmap-tier={trailingEvStyle?.tier}
        data-testid={`peer-matrix-ev-ebitda-${peer.ticker}`}
        title={
          hm && hm.trailingEvEbitda != null
            ? formatHeatmapTooltip('EV/EBITDA', hm.trailingEvEbitda, 'lower')
            : undefined
        }
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          trailingEvStyle ? trailingEvStyle.className : 'text-slate-800 dark:text-slate-200'
        }`}
      >
        {formatMultiple(fwd?.trailingEvEbitda ?? null, 1)}
      </td>
      <td
        data-heatmap-tier={fwdPeStyle?.tier}
        data-testid={`peer-matrix-fwd-pe-${peer.ticker}`}
        title={fwdPeTooltip}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          fwdPeStyle ? fwdPeStyle.className : 'text-slate-900 dark:text-slate-100'
        }`}
      >
        {fwd?.forwardPe ? (
          <span>
            {formatMultiple(fwd.forwardPe.mid, 1)}
            {fwd.horizonLabel && (
              <span
                className={`ml-1 text-[10px] font-sans ${
                  fwdPeStyle ? 'opacity-80' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {fwd.horizonLabel}
              </span>
            )}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">—</span>
        )}
      </td>
      <td
        data-heatmap-tier={fwdEvStyle?.tier}
        data-testid={`peer-matrix-fwd-ev-ebitda-${peer.ticker}`}
        title={fwdEvTooltip}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          fwdEvStyle ? fwdEvStyle.className : 'text-slate-900 dark:text-slate-100'
        }`}
      >
        {fwd?.forwardEvEbitda ? (
          <span>
            {formatMultiple(fwd.forwardEvEbitda.mid, 1)}
            {fwd.horizonLabel && (
              <span
                className={`ml-1 text-[10px] font-sans ${
                  fwdEvStyle ? 'opacity-80' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {fwd.horizonLabel}
              </span>
            )}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">—</span>
        )}
      </td>
      <td
        data-heatmap-tier={salesStyle?.tier}
        title={hm ? formatHeatmapTooltip('TTM Sales', hm.ttmSales) : undefined}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          salesStyle ? salesStyle.className : 'text-slate-800 dark:text-slate-200'
        }`}
      >
        {formatCrores(baseline.sales, 0)}
      </td>
      <td
        data-heatmap-tier={opmStyle?.tier}
        title={hm ? formatHeatmapTooltip('TTM OPM', hm.ttmOpmPct) : undefined}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          opmStyle ? opmStyle.className : 'text-slate-800 dark:text-slate-200'
        }`}
      >
        {formatPercent(baseline.opmPct, 1)}
      </td>
      <td
        data-heatmap-tier={patStyle?.tier}
        title={hm ? formatHeatmapTooltip('TTM PAT', hm.ttmPat) : undefined}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          patStyle ? patStyle.className : 'text-slate-800 dark:text-slate-200'
        }`}
      >
        {formatCrores(baseline.netProfit, 0)}
      </td>
      <td
        data-heatmap-tier={roceRoeStyle?.tier}
        title={roceRoeTitle}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          roceRoeStyle ? roceRoeStyle.className : 'text-slate-700 dark:text-slate-300'
        }`}
      >
        {r.rocePct != null ? `${r.rocePct.toFixed(0)}%` : '—'} /{' '}
        {r.roePct != null ? `${r.roePct.toFixed(0)}%` : '—'}
      </td>
      <td
        data-heatmap-tier={guidedSalesStyle?.tier}
        title={hm ? formatHeatmapTooltip('Guided Sales', hm.guidedSalesMid) : undefined}
        className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap transition-colors ${
          guidedSalesStyle ? guidedSalesStyle.className : 'text-slate-900 dark:text-slate-100'
        }`}
      >
        <span>{guidedSalesText}</span>
        {salesArrow && salesRange && (
          <span className={`ml-1 font-bold ${salesArrow.className}`}>{salesArrow.symbol}</span>
        )}
      </td>
      <td
        data-heatmap-tier={credibilityStyle?.tier}
        title={
          hm
            ? formatHeatmapTooltip('Guidance Credibility', hm.credibilityHitRate)
            : undefined
        }
        className={`py-2.5 pl-2 pr-4 text-right whitespace-nowrap transition-colors ${
          credibilityStyle ? credibilityStyle.className : ''
        }`}
      >
        {cred && cred.evaluatedCount > 0 ? (
          <span className={`font-medium ${credibilityStyle ? '' : styleColor}`}>
            <span className="font-mono tabular-nums">
              {metCount}/{cred.evaluatedCount}
            </span>
            {' · '}
            {cred.managementStyle}
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500 font-mono">—</span>
        )}
      </td>
    </tr>
  );
});
