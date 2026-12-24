import { memo } from 'react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
} from '../../types/financial.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
} from '../../utils/formatters.ts';
import type { computePeerForwardValuation } from '../../utils/guidance.ts';
import { getLatestTtmBaseline } from '../../utils/valuation.ts';
import {
  formatHeatmapTooltip,
  getHeatmapCellStyle,
  type PeerHeatmapScores,
} from '../../utils/peerMatrixHeatmap.ts';
import { hasThesisContent, type StockThesisNote } from '../../utils/researchThesis.ts';
import {
  buildForwardMultipleTooltip,
  buildRoceRoeTitle,
  formatGuidedSalesText,
  getManagementStyleColor,
  renderDirectionSymbol,
} from './peerMatrixRowHelpers.ts';
import { PeerMatrixIdentityCell } from './PeerMatrixIdentityCell.tsx';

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

  const roceRoeTitle = buildRoceRoeTitle(hm);
  const fwdPeTooltip = buildForwardMultipleTooltip({
    label: 'Forward P/E',
    percentile: hm?.forwardPE,
    range: fwd?.forwardPe,
    horizonLabel: fwd?.horizonLabel,
  });
  const fwdEvTooltip = buildForwardMultipleTooltip({
    label: 'Forward EV/EBITDA',
    percentile: hm?.forwardEvEbitda,
    range: fwd?.forwardEvEbitda,
    horizonLabel: fwd?.horizonLabel,
  });

  const salesRange = cred?.latestSalesGrowthRange ?? null;
  const salesArrow = renderDirectionSymbol(cred?.latestSalesDirection ?? null);
  const guidedSalesText = formatGuidedSalesText(salesRange);

  const metCount = (cred?.beatCount ?? 0) + (cred?.inRangeCount ?? 0);
  const styleColor = getManagementStyleColor(cred?.managementStyle);

  const noteHasContent = Boolean(note && hasThesisContent(note));

  return (
    <tr
      className={`transition-colors ${
        isFocal
          ? 'bg-blue-50/50 dark:bg-blue-950/40'
          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
      }`}
    >
      <PeerMatrixIdentityCell
        peer={peer}
        index={index}
        isFocal={isFocal}
        isDark={isDark}
        note={note}
        noteHasContent={noteHasContent}
        onFocusPeer={onFocusPeer}
        onOpenNotesForTicker={onOpenNotesForTicker}
      />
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
