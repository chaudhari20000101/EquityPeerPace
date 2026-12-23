import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Cloud, CloudOff, Download, FileText, Loader2, RotateCcw } from 'lucide-react';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import { exportScenariosToPdf } from '../utils/scenarioPdfExport.ts';
import { ScenarioTableRow } from './scenarios/ScenarioTableRow.tsx';
import {
  computePeerScenarioRow,
  generateScenariosCsv,
  loadScenarioOverrides,
  saveScenarioOverrides,
  type PeerScenarioOverride,
  type PeerScenarioRow,
  type ScenarioMultipleMode,
  type ScenarioOverridesMap,
} from '../utils/valuationScenarios.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface ScenarioValuationTableProps {
  peers: CompanyPeerData[];
  guidanceByTicker: Record<string, ManagementGuidance>;
  focalTicker: string | null;
  onFocusPeer: (ticker: string) => void;
}

export function ScenarioValuationTable({
  peers,
  guidanceByTicker,
  focalTicker,
  onFocusPeer,
}: ScenarioValuationTableProps) {
  const { isDark } = useTheme();
  const {
    user,
    cloudResearchState,
    cloudResearchLoaded,
    researchSyncStatus,
    patchUserResearchStateInCloud,
  } = useAuth();
  const [mode, setMode] = useState<ScenarioMultipleMode>('pe');
  const [overrides, setOverrides] = useState<ScenarioOverridesMap>(() =>
    loadScenarioOverrides(),
  );
  const [csvExported, setCsvExported] = useState(false);
  const appliedCloudScenarioUidRef = useRef<string | null>(null);
  const scenarioPatchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!user) {
      appliedCloudScenarioUidRef.current = null;
      return;
    }
    if (!cloudResearchLoaded || !cloudResearchState) return;
    if (appliedCloudScenarioUidRef.current === user.uid) return;
    appliedCloudScenarioUidRef.current = user.uid;
    setOverrides(cloudResearchState.scenarioOverrides);
    saveScenarioOverrides(cloudResearchState.scenarioOverrides);
  }, [user, cloudResearchLoaded, cloudResearchState]);

  useEffect(() => {
    return () => {
      if (scenarioPatchTimerRef.current !== null) {
        window.clearTimeout(scenarioPatchTimerRef.current);
      }
    };
  }, []);

  const scheduleCloudScenarioPatch = (next: ScenarioOverridesMap) => {
    if (!user) return;
    if (scenarioPatchTimerRef.current !== null) {
      window.clearTimeout(scenarioPatchTimerRef.current);
    }
    scenarioPatchTimerRef.current = window.setTimeout(() => {
      void patchUserResearchStateInCloud({ scenarioOverrides: next });
    }, 1000);
  };

  const rows = useMemo<PeerScenarioRow[]>(() => {
    const out: PeerScenarioRow[] = [];
    peers.forEach((peer, idx) => {
      const key = `${peer.ticker}:${mode}`;
      const row = computePeerScenarioRow({
        peer,
        peerIndex: idx,
        guidance: guidanceByTicker[peer.ticker] ?? null,
        mode,
        override: overrides[key] ?? null,
      });
      if (row) out.push(row);
    });
    return out;
  }, [peers, guidanceByTicker, mode, overrides]);

  const anyCustom = useMemo(
    () => rows.some((r) => r.hasCustomOverride),
    [rows],
  );

  const updateOverrideField = (
    ticker: string,
    field: keyof PeerScenarioOverride,
    raw: string,
  ) => {
    const key = `${ticker}:${mode}`;
    const num = raw.trim() === '' ? null : Number(raw);
    if (num !== null && !Number.isFinite(num)) return;
    setOverrides((prev) => {
      const next: ScenarioOverridesMap = {
        ...prev,
        [key]: {
          ...(prev[key] ?? {}),
          [field]: num,
        },
      };
      saveScenarioOverrides(next);
      scheduleCloudScenarioPatch(next);
      return next;
    });
  };

  const resetPeer = (ticker: string) => {
    const key = `${ticker}:${mode}`;
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[key];
      saveScenarioOverrides(next);
      scheduleCloudScenarioPatch(next);
      return next;
    });
  };

  const resetAllForMode = () => {
    setOverrides((prev) => {
      const next: ScenarioOverridesMap = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.endsWith(`:${mode}`)) next[k] = v;
      }
      saveScenarioOverrides(next);
      scheduleCloudScenarioPatch(next);
      return next;
    });
  };

  const handleExportCsv = () => {
    if (rows.length === 0) return;
    const csv = generateScenariosCsv(rows);
    const slug = peers
      .slice(0, 4)
      .map((p) => p.ticker.toLowerCase())
      .join('-');
    triggerCsvDownload(csv, `equitypeerpace-scenarios-${mode}-${slug || 'basket'}.csv`);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2000);
  };

  const handleExportPdf = async () => {
    await exportScenariosToPdf({
      rows,
      mode,
      tickers: peers.map((p) => p.ticker),
    });
  };

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden"
      data-testid="scenario-valuation-panel"
    >
      {/* Controls Bar */}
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
              onClick={() => setMode('pe')}
              className={`px-2.5 py-1.5 sm:py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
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
              onClick={() => setMode('ev_ebitda')}
              className={`px-2.5 py-1.5 sm:py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400 ${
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
          {user && (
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
              onClick={resetAllForMode}
              className="inline-flex items-center gap-1 h-8 sm:h-7 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset Edits</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            data-testid="export-scenarios-csv-btn"
            className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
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
            onClick={handleExportPdf}
            disabled={rows.length === 0}
            data-testid="export-scenarios-pdf-btn"
            className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:focus-visible:ring-blue-400"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Table */}
      {rows.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {mode === 'ev_ebitda'
            ? 'EV/EBITDA scenarios are excluded for banks/NBFCs or peers missing positive EBITDA. Switch to Forward P/E.'
            : 'Load peers with positive EPS and CMP to model Bull / Base / Bear scenarios.'}
        </div>
      ) : (
        <div className="overflow-x-auto screener-scroll">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <th scope="col" className="py-2.5 pl-4 pr-2 text-left font-semibold whitespace-nowrap">
                  Company
                </th>
                <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                  CMP
                </th>
                <th scope="col" className="py-2.5 px-2 text-right font-semibold whitespace-nowrap">
                  {mode === 'pe' ? 'TTM EPS / P/E' : 'TTM EBITDA / EV'}
                </th>
                <th
                  scope="col"
                  className="py-2.5 px-3 text-center font-semibold whitespace-nowrap border-l border-slate-200 dark:border-slate-800 text-red-700 dark:text-red-400"
                >
                  Bear Case (G% · Mult → Target)
                </th>
                <th
                  scope="col"
                  className="py-2.5 px-3 text-center font-semibold whitespace-nowrap border-l border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                >
                  Base Case (G% · Mult → Target)
                </th>
                <th
                  scope="col"
                  className="py-2.5 px-3 text-center font-semibold whitespace-nowrap border-l border-slate-200 dark:border-slate-800 text-emerald-700 dark:text-emerald-400"
                >
                  Bull Case (G% · Mult → Target)
                </th>
                <th
                  scope="col"
                  className="py-2.5 pl-3 pr-4 text-left font-semibold whitespace-nowrap border-l border-slate-200 dark:border-slate-800 min-w-[145px]"
                >
                  Range vs CMP · R/R
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <ScenarioTableRow
                  key={r.ticker}
                  row={r}
                  mode={mode}
                  isFocal={focalTicker === r.ticker}
                  isDark={isDark}
                  onFocusPeer={onFocusPeer}
                  onUpdateField={updateOverrideField}
                  onResetPeer={resetPeer}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
