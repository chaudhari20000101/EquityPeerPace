import { memo } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import type { GuidanceDriverReference } from '../../types/financial.ts';
import {
  formatSpeakerAttribution,
  getGuidanceMetricShortLabel,
  getGuidanceSourceLabel,
} from '../../utils/guidance.ts';
import { SECTOR_LABELS } from './guidanceDisplay.ts';

interface GuidanceDriversTabProps {
  ticker: string;
  drivers: GuidanceDriverReference[];
  onDeleteGuidanceDriver: (ticker: string, driverId: string) => void;
}

export const GuidanceDriversTab = memo(function GuidanceDriversTab({
  ticker,
  drivers,
  onDeleteGuidanceDriver,
}: GuidanceDriversTabProps) {
  return (
    <div className="overflow-x-auto screener-scroll">
      {drivers.length === 0 ? (
        <div className="px-5 py-8 text-center space-y-2">
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xl mx-auto leading-relaxed">
            No operational unit drivers recorded for{' '}
            <strong className="font-mono text-slate-900 dark:text-slate-100">{ticker}</strong> yet.
            Add drivers such as Store Additions, SSSG %, Capex &amp; Asset Turn, Order Book, Deal
            TCV, or NIM % with speaker and source attribution.
          </p>
        </div>
      ) : (
        <table className="w-full text-xs border-collapse" data-testid="guidance-drivers-table">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <th scope="col" className="py-2.5 pl-5 pr-3 text-left font-semibold whitespace-nowrap">
                Sector
              </th>
              <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                Unit Driver &amp; Guided Range
              </th>
              <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                Impacts
              </th>
              <th scope="col" className="py-2.5 px-3 text-left font-semibold">
                Derivation Logic
              </th>
              <th scope="col" className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">
                Who / Source / Date
              </th>
              <th scope="col" className="py-2.5 pl-3 pr-5 text-right font-semibold whitespace-nowrap">
                Remove
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {drivers.map((drv) => (
              <tr
                key={drv.id}
                className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
              >
                <td className="py-2.5 pl-5 pr-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {SECTOR_LABELS[drv.sectorType]}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {drv.driverName}
                  </div>
                  <div className="font-mono text-[11px] text-blue-800 dark:text-blue-400 mt-0.5">
                    {drv.guidedRangeText}
                  </div>
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  {drv.targetMetrics.map((m) => getGuidanceMetricShortLabel(m)).join(' · ')}
                </td>
                <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-[300px] leading-relaxed">
                  {drv.derivationNote}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {formatSpeakerAttribution(
                      drv.speaker,
                      drv.speakerName,
                      drv.speakerDesignation,
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <span>{getGuidanceSourceLabel(drv.sourceType)}</span>
                    <span>·</span>
                    <span className="font-mono">{drv.sourceDate}</span>
                    {drv.sourceUrl && (
                      <a
                        href={drv.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 min-h-[36px] sm:min-h-0 px-1 sm:px-0 text-blue-700 dark:text-blue-400 hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <span>Link</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </td>
                <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onDeleteGuidanceDriver(ticker, drv.id)}
                    aria-label={`Delete unit driver ${drv.driverName}`}
                    className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 p-1 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
});
