import { useMemo, useState } from 'react';
import { Check, Download, FileText, LayoutGrid, Radar as RadarIcon } from 'lucide-react';
import type {
  CompanyPeerData,
  GuidanceCredibilitySummary,
  ManagementGuidance,
} from '../types/financial.ts';
import {
  computePeerRadarMatrix,
  generatePeerRadarMatrixCsv,
  loadStoredRadarWeights,
  saveStoredRadarWeights,
  sortPeerRadarMatrixRows,
  type RadarMatrixAxisGranularity,
  type RadarMatrixPillarWeights,
  type RadarMatrixSortKey,
} from '../utils/peerRadarMatrix.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { PeerRadarSmallMultipleCard } from './peerMatrix/PeerRadarSmallMultipleCard.tsx';
import { PeerRadarOverlayChart } from './peerMatrix/PeerRadarOverlayChart.tsx';
import { PeerRadarMatrixTable } from './peerMatrix/PeerRadarMatrixTable.tsx';
import { PeerRadarWeightControls } from './peerMatrix/PeerRadarWeightControls.tsx';

type RadarLayoutMode = 'grid' | 'overlay';

interface PeerRadarMatrixViewProps {
  peers: CompanyPeerData[];
  credibilityByTicker: Record<string, GuidanceCredibilitySummary>;
  guidanceByTicker?: Record<string, ManagementGuidance>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
  weights?: RadarMatrixPillarWeights;
  onChangeWeights?: (next: RadarMatrixPillarWeights) => void;
}

export function PeerRadarMatrixView({
  peers,
  credibilityByTicker,
  guidanceByTicker = {},
  focalTicker,
  onFocusPeer,
  weights: controlledWeights,
  onChangeWeights,
}: PeerRadarMatrixViewProps) {
  const { isDark } = useTheme();
  const [layoutMode, setLayoutMode] = useState<RadarLayoutMode>('grid');
  const [granularity, setGranularity] = useState<RadarMatrixAxisGranularity>('pillars');
  const [sortKey, setSortKey] = useState<RadarMatrixSortKey>('compositeScore');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [uncontrolledWeights, setUncontrolledWeights] = useState<RadarMatrixPillarWeights>(() =>
    loadStoredRadarWeights(),
  );
  const pillarWeights = controlledWeights ?? uncontrolledWeights;
  const setPillarWeights = (next: RadarMatrixPillarWeights) => {
    saveStoredRadarWeights(next);
    if (onChangeWeights) {
      onChangeWeights(next);
    } else {
      setUncontrolledWeights(next);
    }
  };
  const [csvExported, setCsvExported] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const matrix = useMemo(
    () => computePeerRadarMatrix(peers, credibilityByTicker, guidanceByTicker, pillarWeights),
    [peers, credibilityByTicker, guidanceByTicker, pillarWeights],
  );

  const sortedRows = useMemo(
    () => sortPeerRadarMatrixRows(matrix.rows, sortKey, sortDir),
    [matrix.rows, sortKey, sortDir],
  );

  const activeAxes = granularity === 'pillars' ? matrix.pillarAxes : matrix.subMetricAxes;

  const handleSort = (key: RadarMatrixSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'ticker' || key === 'stockPE' ? 'asc' : 'desc');
    }
  };

  const handleExportCsv = () => {
    if (sortedRows.length === 0) return;
    const csv = generatePeerRadarMatrixCsv(sortedRows, pillarWeights);
    const slug = peers
      .slice(0, 4)
      .map((p) => p.ticker.toLowerCase())
      .join('-');
    triggerCsvDownload(csv, `equitypeerpace-radar-matrix-${slug || 'basket'}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  };

  const handleExportPdf = async () => {
    if (sortedRows.length === 0 || exportingPdf) return;
    setExportingPdf(true);
    try {
      const { exportRadarMatrixToPdf } = await import('../utils/radarMatrixPdfExport.ts');
      await exportRadarMatrixToPdf({
        rows: sortedRows,
        weights: pillarWeights,
        tickers: peers.map((p) => p.ticker),
        focalTicker,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  if (peers.length === 0) {
    return (
      <div
        data-testid="peer-radar-matrix-empty"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-8 text-center text-xs text-slate-500 dark:text-slate-400"
      >
        Select at least one company to build the Multi-Axis Peer Radar Matrix.
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="peer-radar-matrix-view">
      {/* Control Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Multi-Axis Peer Radar Matrix
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {matrix.isSinglePeer
              ? 'Single stock loaded — add 2+ peers for basket-relative percentile comparison across all 4 pillars.'
              : 'Side-by-side comparison of Valuation, Return on Capital, Margin Trends, and Guidance Reliability vs Basket Avg (dashed).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Axis Granularity Segmented Control */}
          <div
            role="group"
            aria-label="Radar axis granularity"
            className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <button
              type="button"
              onClick={() => setGranularity('pillars')}
              aria-pressed={granularity === 'pillars'}
              data-testid="radar-matrix-granularity-pillars"
              className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                granularity === 'pillars'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              4 Pillars
            </button>
            <button
              type="button"
              onClick={() => setGranularity('sub_metrics')}
              aria-pressed={granularity === 'sub_metrics'}
              data-testid="radar-matrix-granularity-sub"
              className={`min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                granularity === 'sub_metrics'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              7 Sub-Metrics
            </button>
          </div>

          {/* Layout Mode Segmented Control */}
          <div
            role="group"
            aria-label="Radar matrix layout mode"
            className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('grid')}
              aria-pressed={layoutMode === 'grid'}
              data-testid="radar-matrix-layout-grid"
              className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                layoutMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Side-by-Side</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('overlay')}
              aria-pressed={layoutMode === 'overlay'}
              data-testid="radar-matrix-layout-overlay"
              className={`inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
                layoutMode === 'overlay'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <RadarIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Overlay</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            data-testid="export-radar-matrix-csv-btn"
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            {csvExported ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>CSV</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>CSV</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleExportPdf()}
            disabled={exportingPdf}
            data-testid="export-radar-matrix-pdf-btn"
            className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>{exportingPdf ? 'PDF...' : 'PDF'}</span>
          </button>
        </div>
      </div>

      <PeerRadarWeightControls weights={pillarWeights} onChangeWeights={setPillarWeights} />

      {/* Radar Visualization Area */}
      {layoutMode === 'grid' ? (
        <div
          data-testid="radar-matrix-grid"
          className={
            sortedRows.length === 1
              ? 'grid grid-cols-1 max-w-md gap-4'
              : sortedRows.length === 2
                ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                : sortedRows.length === 3
                  ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'
                  : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4'
          }
        >
          {sortedRows.map((row) => (
            <PeerRadarSmallMultipleCard
              key={row.ticker}
              row={row}
              axes={activeAxes}
              granularity={granularity}
              isFocal={focalTicker === row.ticker}
              isSinglePeer={matrix.isSinglePeer}
              isDark={isDark}
              onFocusPeer={onFocusPeer}
            />
          ))}
        </div>
      ) : (
        <PeerRadarOverlayChart
          rows={sortedRows}
          axes={activeAxes}
          granularity={granularity}
          focalTicker={focalTicker}
          isSinglePeer={matrix.isSinglePeer}
          isDark={isDark}
          onFocusPeer={onFocusPeer}
        />
      )}

      {/* Side-by-Side Numeric Matrix Table */}
      <PeerRadarMatrixTable
        rows={sortedRows}
        weightShares={matrix.normalizedWeightShares}
        focalTicker={focalTicker}
        sortKey={sortKey}
        sortDir={sortDir}
        isDark={isDark}
        onSort={handleSort}
        onFocusPeer={onFocusPeer}
      />
    </div>
  );
}
