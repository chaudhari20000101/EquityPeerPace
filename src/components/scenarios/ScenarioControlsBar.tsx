import { Check, Cloud, CloudOff, Download, FileText, Loader2, RotateCcw } from 'lucide-react';
import type { ScenarioMultipleMode } from '../../utils/valuationScenarios.ts';
import type { ResearchSyncStatus } from '../../context/AuthContext.tsx';

interface ScenarioControlsBarProps {
  mode: ScenarioMultipleMode;
  onModeChange: (next: ScenarioMultipleMode) => void;
  showCloudStatus: boolean;
  researchSyncStatus: ResearchSyncStatus;
  anyCustom: boolean;
  canExport: boolean;
  csvExported: boolean;
  onResetAll: () => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
}

export function ScenarioControlsBar({
  mode,
  onModeChange,
  showCloudStatus,
  researchSyncStatus,
  anyCustom,
  canExport,
  csvExported,
  onResetAll,
  onExportCsv,
  onExportPdf,
}: ScenarioControlsBarProps) {
  return (
    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div
          className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
          role="group"
          aria-label="Scenario exit multiple basis"
        >
          <button
            type="button"
            data-testid="scenario-mode-pe-btn"
            aria-pressed={mode === 'pe'}
            onClick={() => onModeChange('pe')}
            className={`min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
              mode === 'pe'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Forward P/E
          </button>
          <button
            type="button"
            data-testid="scenario-mode-ev-btn"
            aria-pressed={mode === 'ev_ebitda'}
            onClick={() => onModeChange('ev_ebitda')}
            className={`min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
              mode === 'ev_ebitda'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Forward EV/EBITDA
          </button>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Pre-filled from management guidance (or 3Y CAGR). Edit growth % or exit multiple inline.
        </span>
        {showCloudStatus && (
          <span
            data-testid="scenario-sync-status"
            className={`inline-flex items-center gap-1 text-[10px] font-medium whitespace-nowrap ${
              researchSyncStatus === 'synced'
                ? 'text-emerald-700 dark:text-emerald-400'
                : researchSyncStatus === 'syncing'
                  ? 'text-blue-700 dark:text-blue-400'
                  : researchSyncStatus === 'error'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {researchSyncStatus === 'syncing' ? (
              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
            ) : researchSyncStatus === 'error' ? (
              <CloudOff className="w-3 h-3" aria-hidden="true" />
            ) : (
              <Cloud className="w-3 h-3" aria-hidden="true" />
            )}
            <span>
              {researchSyncStatus === 'syncing'
                ? 'Syncing…'
                : researchSyncStatus === 'synced'
                  ? 'Cloud synced'
                  : researchSyncStatus === 'error'
                    ? 'Sync error'
                    : 'Cloud ready'}
            </span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {anyCustom && (
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset Edits</span>
          </button>
        )}
        <button
          type="button"
          onClick={onExportCsv}
          disabled={!canExport}
          data-testid="export-scenarios-csv-btn"
          className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
          onClick={onExportPdf}
          disabled={!canExport}
          data-testid="export-scenarios-pdf-btn"
          className="inline-flex items-center gap-1.5 min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
        >
          <FileText className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          <span>PDF</span>
        </button>
      </div>
    </div>
  );
}
