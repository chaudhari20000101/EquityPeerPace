import type {
  ChartGuidanceMarkerMeta,
  GuidanceMetric,
  GuidanceRevisionDirection,
  GuidanceVerdict,
  MetricUnit,
  PriceDataSource,
} from '../../types/financial.ts';
import type { AlignedChartRow } from '../../utils/valuation.ts';
import type { ChartEventMarker } from '../../utils/valuationScenarios.ts';
import {
  getGuidanceSourceLabel,
  isGuidanceDataKey,
  isLowerBetterMetric,
} from '../../utils/guidance.ts';
import {
  formatCrores,
  formatCurrencyInr,
  formatFullDate,
  formatIndianNumber,
  formatMultiple,
  formatPercent,
} from '../../utils/formatters.ts';

export interface CustomTooltipPayloadItem {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
  payload?: AlignedChartRow;
}

export function formatTooltipValue(
  value: number,
  unit: MetricUnit,
  fairComparison: boolean,
): string {
  if (fairComparison) return formatPercent(value, 1, true);
  if (unit === 'INR') return formatCurrencyInr(value, 1);
  if (unit === 'Cr') return formatCrores(value, 0);
  if (unit === '%') return formatPercent(value, 1);
  if (unit === 'days') return `${formatIndianNumber(value, 0)} days`;
  if (unit === 'count') return formatIndianNumber(Math.round(value), 0);
  return formatMultiple(value, 1);
}

export function getMarkerVerdictColor(verdict: GuidanceVerdict, isDark = false): string {
  switch (verdict) {
    case 'beat':
      return isDark ? '#34D399' : '#15803D';
    case 'missed':
      return isDark ? '#F87171' : '#DC2626';
    case 'in_range':
    default:
      return isDark ? '#60A5FA' : '#1D4ED8';
  }
}

export function formatVerdictLabel(verdict: GuidanceVerdict): { text: string; className: string } {
  switch (verdict) {
    case 'beat':
      return { text: 'Beat', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'in_range':
      return { text: 'In-Range', className: 'text-blue-700 dark:text-blue-400' };
    case 'missed':
      return { text: 'Missed', className: 'text-red-700 dark:text-red-400' };
    default:
      return { text: 'Forward Target', className: 'text-blue-700 dark:text-blue-400' };
  }
}

export function formatDirectionSummary(
  dir: GuidanceRevisionDirection,
  metric?: GuidanceMetric,
): {
  text: string;
  className: string;
} {
  const lowerBetter = metric ? isLowerBetterMetric(metric) : false;
  switch (dir) {
    case 'raised':
      return {
        text: '↑ Raised',
        className: lowerBetter
          ? 'text-red-700 dark:text-red-400'
          : 'text-emerald-700 dark:text-emerald-400',
      };
    case 'lowered':
      return {
        text: '↓ Lowered',
        className: lowerBetter
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-red-700 dark:text-red-400',
      };
    case 'narrowed':
      return { text: '↔ Narrowed', className: 'text-blue-700 dark:text-blue-400' };
    case 'widened':
      return { text: '↔ Widened', className: 'text-amber-700 dark:text-amber-400' };
    case 'reiterated':
      return { text: '→ Reiterated', className: 'text-slate-600 dark:text-slate-400' };
    default:
      return { text: '• Initial', className: 'text-slate-600 dark:text-slate-400' };
  }
}

function formatBackupPriceSourceLabel(source?: PriceDataSource): string | null {
  switch (source) {
    case 'moneycontrol':
      return 'Moneycontrol';
    case 'groww':
      return 'Groww';
    case 'csv':
      return 'CSV';
    default:
      return null;
  }
}

export function ChartTooltipContent({
  active,
  payload,
  unit,
  fairComparison,
  peerOrder,
  peerColorByTicker,
  priceSourceByTicker,
  showPriceSource,
  eventMarkersByDate,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  unit: MetricUnit;
  fairComparison: boolean;
  peerOrder: string[];
  peerColorByTicker: Record<string, string>;
  priceSourceByTicker: Record<string, PriceDataSource | undefined>;
  showPriceSource: boolean;
  eventMarkersByDate?: Record<string, ChartEventMarker>;
}) {
  if (!active || !payload || payload.length === 0) return null;

  const rowMeta = payload[0]?.payload;
  const dateLabel = rowMeta?.date ? formatFullDate(rowMeta.date) : '';
  const eventAtDate = rowMeta?.date ? eventMarkersByDate?.[rowMeta.date] : undefined;

  const markerMap = rowMeta?.guidMarkers;
  const visibleMarkers: ChartGuidanceMarkerMeta[] = [];
  if (markerMap) {
    for (const ticker of peerOrder) {
      const m = markerMap[ticker];
      if (m) visibleMarkers.push(m);
    }
  } else if (rowMeta?.guidMarker) {
    visibleMarkers.push(rowMeta.guidMarker);
  }

  const peerEntries = payload.filter(
    (entry) =>
      entry.dataKey &&
      !isGuidanceDataKey(String(entry.dataKey)) &&
      typeof entry.value === 'number' &&
      Number.isFinite(entry.value),
  );

  if (peerEntries.length === 0 && visibleMarkers.length === 0) return null;

  return (
    <div className="bg-white/98 dark:bg-slate-900/98 border border-slate-200 dark:border-slate-700 shadow-lg rounded-md px-3 py-2.5 text-xs min-w-[235px] max-w-[310px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
        <span className="font-semibold text-slate-900 dark:text-slate-100">{dateLabel}</span>
        {rowMeta?.isFuture && (
          <span className="text-[10px] font-mono uppercase tracking-wider text-blue-700 dark:text-blue-400 font-semibold">
            Guided
          </span>
        )}
      </div>

      {peerEntries.length > 0 && (
        <div className="space-y-1">
          {peerEntries
            .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
            .map((entry) => {
              const tickerKey = String(entry.dataKey);
              const actualPeriod = rowMeta?.actualDots?.[tickerKey];
              const rawVal = rowMeta?.rawValues?.[tickerKey];
              const hasRaw =
                fairComparison && typeof rawVal === 'number' && Number.isFinite(rawVal);
              const backupSourceLabel = showPriceSource
                ? formatBackupPriceSourceLabel(priceSourceByTicker[tickerKey])
                : null;
              return (
                <div
                  key={tickerKey}
                  className="flex items-center justify-between gap-4"
                >
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                    <span
                      className={`w-2 h-2 shrink-0 ${
                        actualPeriod ? 'rounded-full ring-2 ring-slate-200 dark:ring-slate-700' : 'rounded-xs'
                      }`}
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="font-mono">{entry.name}</span>
                    {actualPeriod && (
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        · {actualPeriod}
                      </span>
                    )}
                    {backupSourceLabel && (
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        · {backupSourceLabel}
                      </span>
                    )}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatTooltipValue(entry.value as number, unit, fairComparison)}
                    {hasRaw && (
                      <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">
                        ({formatTooltipValue(rawVal, unit, false)})
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
        </div>
      )}

      {visibleMarkers.length > 0 && (
        <div
          className={`${
            peerEntries.length > 0 ? 'mt-2 pt-2 border-t border-slate-100 dark:border-slate-800' : ''
          } space-y-2`}
        >
          {visibleMarkers.length > 1 && (
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
              Guided Targets ({visibleMarkers.length} peers)
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 space-y-2">
            {visibleMarkers.map((marker, idx) => {
              const verdictInfo = formatVerdictLabel(marker.verdict);
              const dirInfo = formatDirectionSummary(marker.latestDirection, marker.metric);
              const swatchColor = peerColorByTicker[marker.ticker] ?? '#60A5FA';
              const isEstimated = marker.guidanceBasis === 'estimated';
              const sourceLabel = marker.latestSourceType
                ? getGuidanceSourceLabel(marker.latestSourceType)
                : null;
              return (
                <div
                  key={`${marker.ticker}-${marker.entryId}`}
                  className={idx > 0 ? 'pt-2 space-y-0.5' : 'space-y-0.5'}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-slate-100 min-w-0">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: swatchColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {marker.ticker} · {marker.periodLabel}
                        {isEstimated && (
                          <span className="ml-1 font-sans text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                            · Estimated
                          </span>
                        )}
                      </span>
                    </span>
                    <span className={`font-semibold text-[11px] whitespace-nowrap ${verdictInfo.className}`}>
                      {verdictInfo.text}
                    </span>
                  </div>

                  {visibleMarkers.length === 1 && marker.rawPhrase && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 italic truncate">
                      “{marker.rawPhrase}”
                    </div>
                  )}

                  {marker.derivationBasis && (
                    <div className="text-[10.5px] text-amber-800 dark:text-amber-300 leading-snug line-clamp-2">
                      Basis: {marker.derivationBasis}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5 pt-0.5 font-mono tabular-nums text-[11px]">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">L:</span>{' '}
                      <span className="text-slate-900 dark:text-slate-100">
                        {formatTooltipValue(marker.low, marker.unit, false)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">M:</span>{' '}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatTooltipValue(marker.mid, marker.unit, false)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">H:</span>{' '}
                      <span className="text-slate-900 dark:text-slate-100">
                        {formatTooltipValue(marker.high, marker.unit, false)}
                      </span>
                    </div>
                  </div>

                  {marker.actual !== null && (
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                      <span>Actual:</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {formatTooltipValue(marker.actual, marker.unit, false)}
                        {marker.variancePct !== null && (
                          <span className={`ml-1 ${verdictInfo.className}`}>
                            ({formatPercent(marker.variancePct, 1, true)})
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      Rev ({marker.latestAsOfQuarter}):
                    </span>
                    <span className={`font-semibold ${dirInfo.className}`}>
                      {dirInfo.text}
                      {marker.revisionCount > 1 ? ` · ${marker.revisionCount} calls` : ''}
                    </span>
                  </div>

                  {(marker.latestSpeaker || sourceLabel) && (
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {[marker.latestSpeaker, sourceLabel].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="text-[10px] text-blue-700 dark:text-blue-400 font-medium pt-0.5">
            Click any peer marker for full Q1→Q4 revision trail &amp; drivers
          </div>
        </div>
      )}

      {eventAtDate && (
        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                eventAtDate.kind === 'guidance_revision'
                  ? eventAtDate.direction === 'raised'
                    ? 'bg-emerald-500'
                    : eventAtDate.direction === 'lowered'
                      ? 'bg-red-500'
                      : 'bg-blue-500'
                  : 'bg-slate-400'
              }`}
            />
            <span className="text-slate-800 dark:text-slate-100">{eventAtDate.title}</span>
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
            {eventAtDate.detail}
          </div>
        </div>
      )}
    </div>
  );
}
