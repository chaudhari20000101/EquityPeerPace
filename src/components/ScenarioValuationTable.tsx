import { useEffect, useMemo, useRef, useState } from 'react';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
import { exportScenariosToPdf } from '../utils/scenarioPdfExport.ts';
import { ScenarioControlsBar } from './scenarios/ScenarioControlsBar.tsx';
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
      <ScenarioControlsBar
        mode={mode}
        onModeChange={setMode}
        showCloudStatus={Boolean(user)}
        researchSyncStatus={researchSyncStatus}
        anyCustom={anyCustom}
        canExport={rows.length > 0}
        csvExported={csvExported}
        onResetAll={resetAllForMode}
        onExportCsv={handleExportCsv}
        onExportPdf={() => void handleExportPdf()}
      />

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
