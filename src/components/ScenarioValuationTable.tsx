import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Cloud, CloudOff, Download, FileText, Loader2, RotateCcw } from 'lucide-react';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import {
  formatCurrencyInr,
  formatMultiple,
  formatPercent,
  getPeerColor,
} from '../utils/formatters.ts';
import { triggerCsvDownload } from '../utils/peerMatrixCsvExport.ts';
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

function upsideClass(pct: number): string {
  if (pct >= 10) return 'text-emerald-700 dark:text-emerald-400';
  if (pct >= 0) return 'text-emerald-600/80 dark:text-emerald-400/80';
  if (pct <= -10) return 'text-red-700 dark:text-red-400';
  return 'text-red-600/80 dark:text-red-400/80';
}

function formatSignedPct(v: number): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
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
    if (rows.length === 0) return;
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `EquityPeerPace — Bull / Base / Bear Forward Valuation (${mode === 'pe' ? 'Forward P/E' : 'Forward EV/EBITDA'})`,
      36,
      40,
    );
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100);
    doc.text(
      `Generated ${new Date().toLocaleDateString('en-IN')} · ${rows.length} peers · Local-first scenario assumptions`,
      36,
      56,
    );

    const headers = [
      'Ticker',
      'Horizon',
      'Source',
      'CMP (INR)',
      'Bear G%',
      'Bear Mult',
      'Bear Target',
      'Base G%',
      'Base Mult',
      'Base Target',
      'Bull G%',
      'Bull Mult',
      'Bull Target',
      'R/R',
    ];
    const colWidths = [68, 52, 52, 56, 48, 48, 68, 48, 48, 68, 48, 48, 68, 42];
    let y = 84;
    let x = 36;
    doc.setFillColor(241, 245, 249);
    doc.rect(36, y - 14, colWidths.reduce((a, b) => a + b, 0), 20, 'F');
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    headers.forEach((h, i) => {
      doc.text(h, x + 3, y, { maxWidth: colWidths[i] - 4 });
      x += colWidths[i];
    });

    y += 18;
    doc.setFont('helvetica', 'normal');
    for (const r of rows) {
      if (y > 540) {
        doc.addPage();
        y = 48;
      }
      x = 36;
      const vals = [
        r.ticker,
        r.horizonLabel,
        r.source,
        `Rs ${Math.round(r.cmp)}`,
        formatSignedPct(r.bear.growthPct),
        `${r.bear.targetMultiple.toFixed(1)}x`,
        `Rs ${r.bear.impliedPrice} (${formatSignedPct(r.bear.upsidePct)})`,
        formatSignedPct(r.base.growthPct),
        `${r.base.targetMultiple.toFixed(1)}x`,
        `Rs ${r.base.impliedPrice} (${formatSignedPct(r.base.upsidePct)})`,
        formatSignedPct(r.bull.growthPct),
        `${r.bull.targetMultiple.toFixed(1)}x`,
        `Rs ${r.bull.impliedPrice} (${formatSignedPct(r.bull.upsidePct)})`,
        r.riskRewardRatio !== null ? `${r.riskRewardRatio.toFixed(2)}x` : '-',
      ];
      vals.forEach((val, i) => {
        doc.text(val, x + 3, y, { maxWidth: colWidths[i] - 4 });
        x += colWidths[i];
      });
      y += 18;
      doc.setDrawColor(226, 232, 240);
      doc.line(36, y - 10, 36 + colWidths.reduce((a, b) => a + b, 0), y - 10);
    }

    const slug = peers
      .slice(0, 4)
      .map((p) => p.ticker.toLowerCase())
      .join('-');
    doc.save(`equitypeerpace-scenarios-${mode}-${slug || 'basket'}.pdf`);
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
              onClick={() => setMode('pe')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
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
              onClick={() => setMode('ev_ebitda')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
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
              className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Edits</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={rows.length === 0}
            data-testid="export-scenarios-csv-btn"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {csvExported ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>CSV</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>CSV</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={rows.length === 0}
            data-testid="export-scenarios-pdf-btn"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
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
              {rows.map((r) => {
                const isFocal = focalTicker === r.ticker;
                const minP = Math.min(r.bear.impliedPrice, r.cmp);
                const maxP = Math.max(r.bull.impliedPrice, r.cmp);
                const span = Math.max(1, maxP - minP);
                const cmpPos = ((r.cmp - minP) / span) * 100;
                const bearPos = ((r.bear.impliedPrice - minP) / span) * 100;
                const bullPos = ((r.bull.impliedPrice - minP) / span) * 100;
                const basePos = ((r.base.impliedPrice - minP) / span) * 100;

                const sourceLabel =
                  r.source === 'custom'
                    ? 'Custom'
                    : r.source === 'guided'
                      ? 'Guided'
                      : '3Y Est.';

                return (
                  <tr
                    key={r.ticker}
                    className={
                      isFocal
                        ? 'bg-blue-50/40 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onFocusPeer(r.ticker)}
                          className="inline-flex items-center gap-1.5 text-left cursor-pointer focus-visible:underline"
                        >
                          <span
                            className="w-2 h-2 rounded-xs shrink-0"
                            style={{ backgroundColor: getPeerColor(r.peerIndex, isDark) }}
                          />
                          <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                            {r.ticker}
                          </span>
                        </button>
                        {r.hasCustomOverride && (
                          <button
                            type="button"
                            onClick={() => resetPeer(r.ticker)}
                            title={`Reset ${r.ticker} assumptions`}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        {r.horizonLabel} ·{' '}
                        <span
                          className={
                            r.source === 'guided'
                              ? 'text-blue-700 dark:text-blue-400 font-semibold'
                              : r.source === 'custom'
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : ''
                          }
                        >
                          {sourceLabel}
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrencyInr(r.cmp, 0)}
                    </td>

                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <div>
                        {mode === 'pe'
                          ? `₹${r.baseTtmMetric.toFixed(1)}`
                          : `₹${Math.round(r.baseTtmMetric).toLocaleString('en-IN')}Cr`}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {formatMultiple(r.currentMultiple, 1)}
                      </div>
                    </td>

                    {/* Bear / Base / Bull interactive cells */}
                    {(['bear', 'base', 'bull'] as const).map((tier) => {
                      const sc = r[tier];
                      const gField = `${tier}GrowthPct` as keyof PeerScenarioOverride;
                      const mField = `${tier}Multiple` as keyof PeerScenarioOverride;
                      return (
                        <td
                          key={tier}
                          className="py-2 px-2.5 border-l border-slate-100 dark:border-slate-800 whitespace-nowrap"
                        >
                          <div className="flex items-center justify-center gap-1">
                            <label className="sr-only" htmlFor={`${r.ticker}-${tier}-g`}>
                              {r.ticker} {tier} growth %
                            </label>
                            <input
                              id={`${r.ticker}-${tier}-g`}
                              type="number"
                              step="1"
                              value={sc.growthPct}
                              onChange={(e) => updateOverrideField(r.ticker, gField, e.target.value)}
                              title={`${tier} earnings growth %`}
                              className="w-[52px] h-6 px-1 text-right font-mono text-[11px] tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
                            />
                            <span className="text-[10px] text-slate-400">%</span>
                            <label className="sr-only" htmlFor={`${r.ticker}-${tier}-m`}>
                              {r.ticker} {tier} exit multiple
                            </label>
                            <input
                              id={`${r.ticker}-${tier}-m`}
                              type="number"
                              step="0.5"
                              min="1"
                              value={sc.targetMultiple}
                              onChange={(e) => updateOverrideField(r.ticker, mField, e.target.value)}
                              title={`${tier} exit ${mode === 'pe' ? 'P/E' : 'EV/EBITDA'} multiple`}
                              className="w-[50px] h-6 px-1 text-right font-mono text-[11px] tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-600"
                            />
                            <span className="text-[10px] text-slate-400">x</span>
                          </div>
                          <div className="text-center font-mono tabular-nums mt-1">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              ₹{sc.impliedPrice.toLocaleString('en-IN')}
                            </span>{' '}
                            <span className={`text-[10px] font-semibold ${upsideClass(sc.upsidePct)}`}>
                              ({formatPercent(sc.upsidePct, 1, true)})
                            </span>
                          </div>
                        </td>
                      );
                    })}

                    {/* Visual Range Bar & Risk/Reward */}
                    <td className="py-2.5 pl-3 pr-4 border-l border-slate-100 dark:border-slate-800 whitespace-nowrap">
                      <div className="relative h-2.5 w-32 bg-slate-100 dark:bg-slate-800 rounded-full overflow-visible my-1">
                        <div
                          className="absolute top-0.5 h-1.5 rounded-full bg-gradient-to-r from-red-400 via-slate-400 to-emerald-500 opacity-75"
                          style={{
                            left: `${Math.min(bearPos, bullPos)}%`,
                            width: `${Math.max(4, Math.abs(bullPos - bearPos))}%`,
                          }}
                        />
                        <div
                          className="absolute -top-0.5 w-1 h-3.5 rounded-xs bg-blue-600 dark:bg-blue-400"
                          style={{ left: `${basePos}%` }}
                          title={`Base target ₹${r.base.impliedPrice}`}
                        />
                        <div
                          className="absolute -top-1 w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-white border-2 border-white dark:border-slate-900 shadow-xs"
                          style={{ left: `calc(${cmpPos}% - 5px)` }}
                          title={`CMP ₹${Math.round(r.cmp)}`}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                        <span>CMP pin</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {r.riskRewardRatio !== null ? `R/R ${r.riskRewardRatio.toFixed(1)}x` : 'R/R —'}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
