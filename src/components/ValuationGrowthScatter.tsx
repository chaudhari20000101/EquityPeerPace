import { useMemo, useState } from 'react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import { ScatterQuadrantSidebar } from './scatter/ScatterQuadrantSidebar.tsx';
import { ScatterPlotArea } from './scatter/ScatterPlotArea.tsx';
import {
  ScatterControlsBar,
  ScatterMobilePresetStrip,
} from './scatter/ScatterControlsBar.tsx';
import {
  computeScatterDomains,
  getScatterQuadrantName,
  getScatterQuadrantTone,
} from './scatter/scatterDomainHelpers.ts';
import {
  buildValuationGrowthScatter,
  generateScatterCsv,
  type ScatterMetricId,
  type ValuationGrowthScatterPoint,
} from '../utils/valuationScenarios.ts';
import { useTheme } from '../context/ThemeContext.tsx';

interface ValuationGrowthScatterProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}



export function ValuationGrowthScatter({
  peers,
  guidanceByTicker,
  credibilityByTicker,
  focalTicker,
  onFocusPeer,
}: ValuationGrowthScatterProps) {
  const { isDark } = useTheme();
  const [xMetric, setXMetric] = useState<ScatterMetricId>('ttm_pe');
  const [yMetric, setYMetric] = useState<ScatterMetricId>('sales_growth_yoy');
  const [exported, setExported] = useState(false);

  const scatter = useMemo(
    () =>
      buildValuationGrowthScatter({
        peers,
        xMetric,
        yMetric,
        guidanceByTicker,
        credibilityByTicker,
      }),
    [peers, xMetric, yMetric, guidanceByTicker, credibilityByTicker],
  );

  const domains = useMemo(
    () => computeScatterDomains(scatter.points, scatter.xDef.unit),
    [scatter.points, scatter.xDef.unit],
  );

  const handleExportCsv = () => {
    if (scatter.points.length === 0) return;
    const csv = generateScatterCsv(scatter);
    const slug = peers
      .slice(0, 4)
      .map((p) => p.ticker.toLowerCase())
      .join('-');
    triggerCsvDownload(csv, `equitypeerpace-scatter-${slug || 'basket'}.csv`);
    setExported(true);
    window.setTimeout(() => setExported(false), 2000);
  };

  const handleApplyPreset = (nextX: ScatterMetricId, nextY: ScatterMetricId) => {
    setXMetric(nextX);
    setYMetric(nextY);
  };

  const quadrantTone = getScatterQuadrantTone;

  const quadrantName = (q: ValuationGrowthScatterPoint['quadrant']) =>
    getScatterQuadrantName(q, scatter.quadrantLabels, Boolean(scatter.xDef.lowerIsBetter));

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
      data-testid="valuation-growth-scatter-panel"
    >
      <ScatterControlsBar
        xMetric={xMetric}
        yMetric={yMetric}
        hasPoints={scatter.points.length > 0}
        exported={exported}
        onChangeX={setXMetric}
        onChangeY={setYMetric}
        onApplyPreset={handleApplyPreset}
        onExportCsv={handleExportCsv}
      />

      {/* Main Content */}
      <div className="p-4">
        <ScatterMobilePresetStrip
          xMetric={xMetric}
          yMetric={yMetric}
          onApplyPreset={handleApplyPreset}
        />

        {scatter.points.length === 0 ? (
          <div className="h-[340px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-md px-4">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              No peers have both {scatter.xDef.shortLabel} and {scatter.yDef.shortLabel}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
              Forward metrics require imported management guidance. Switch to{' '}
              <button
                type="button"
                onClick={() => handleApplyPreset('ttm_pe', 'sales_growth_yoy')}
                className="inline-flex items-center min-h-[36px] sm:min-h-0 px-1 sm:px-0 text-blue-700 dark:text-blue-400 underline font-medium cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                P/E vs Sales YoY
              </button>{' '}
              or load guidance for this peer basket.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <ScatterPlotArea
              points={scatter.points}
              xLabel={scatter.xDef.label}
              xShortLabel={scatter.xDef.shortLabel}
              xUnit={scatter.xDef.unit}
              yShortLabel={scatter.yDef.shortLabel}
              yUnit={scatter.yDef.unit}
              lowerIsBetter={Boolean(scatter.xDef.lowerIsBetter)}
              medianX={scatter.medianX}
              medianY={scatter.medianY}
              quadrantLabels={scatter.quadrantLabels}
              domains={domains}
              focalTicker={focalTicker}
              isDark={isDark}
              onFocusPeer={onFocusPeer}
              getQuadrantTone={quadrantTone}
              getQuadrantName={quadrantName}
            />

            <ScatterQuadrantSidebar
              points={scatter.points}
              omittedTickers={scatter.omittedTickers}
              xUnit={scatter.xDef.unit}
              yUnit={scatter.yDef.unit}
              focalTicker={focalTicker}
              isDark={isDark}
              onFocusPeer={onFocusPeer}
              getQuadrantTone={quadrantTone}
              getQuadrantName={quadrantName}
            />
          </div>
        )}
      </div>
    </div>
  );
}
