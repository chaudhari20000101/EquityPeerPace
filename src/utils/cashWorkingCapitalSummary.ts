import type { CompanyPeerData } from '../types/financial.ts';
import { isBankOrFinancePeer } from './valuation.ts';
import {
  computePeerCashConversionSeries,
  type PeerCashConversionSummary,
} from './cashWorkingCapital.ts';

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function computePeerCashConversionSummary(
  peer: CompanyPeerData,
  peerIndex: number,
): PeerCashConversionSummary {
  const isBank = isBankOrFinancePeer(peer);
  const series = computePeerCashConversionSeries(peer);
  const latest = series.length > 0 ? series[series.length - 1] : null;
  const prev = series.length > 1 ? series[series.length - 2] : null;

  const recent3 = series
    .slice(-3)
    .map((p) => p.cfoToPatPct)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const avg3yCfoToPatPct =
    recent3.length > 0
      ? round1(recent3.reduce((acc, v) => acc + v, 0) / recent3.length)
      : null;

  const cccDeltaYoy =
    latest?.cashConversionCycle != null && prev?.cashConversionCycle != null
      ? round1(latest.cashConversionCycle - prev.cashConversionCycle)
      : null;

  const wcDeltaYoy =
    latest?.workingCapitalDays != null && prev?.workingCapitalDays != null
      ? round1(latest.workingCapitalDays - prev.workingCapitalDays)
      : null;

  return {
    ticker: peer.ticker,
    companyName: peer.companyName,
    peerIndex,
    isBank,
    latestPeriodLabel: latest?.periodLabel ?? null,
    salesCr: latest?.salesCr ?? null,
    ebitdaCr: latest?.ebitdaCr ?? null,
    patCr: latest?.patCr ?? null,
    cfoCr: latest?.cfoCr ?? null,
    capexCr: latest?.capexCr ?? null,
    fcfCr: latest?.fcfCr ?? null,
    cfoToEbitdaPct: latest?.cfoToEbitdaPct ?? null,
    cfoToPatPct: latest?.cfoToPatPct ?? null,
    fcfToPatPct: latest?.fcfToPatPct ?? null,
    fcfMarginPct: latest?.fcfMarginPct ?? null,
    avg3yCfoToPatPct,
    debtorDays: latest?.debtorDays ?? null,
    inventoryDays: latest?.inventoryDays ?? null,
    daysPayable: latest?.daysPayable ?? null,
    cashConversionCycle: latest?.cashConversionCycle ?? null,
    cccDeltaYoy,
    workingCapitalDays: latest?.workingCapitalDays ?? null,
    wcDeltaYoy,
  };
}

export function generateCashWcCsv(summaries: PeerCashConversionSummary[]): string {
  const header = [
    'Ticker',
    'Company',
    'FY Period',
    'Bank/NBFC',
    'CFO (Cr)',
    'Capex (Cr)',
    'FCF (Cr)',
    'CFO/EBITDA %',
    'CFO/PAT %',
    '3Y Avg CFO/PAT %',
    'FCF/PAT %',
    'FCF Margin %',
    'Debtor Days',
    'Inventory Days',
    'Payable Days',
    'CCC (Days)',
    'CCC YoY Delta',
    'WC Days',
    'WC YoY Delta',
  ];
  const lines = [header.join(',')];
  const fmt = (v: number | null) => (v !== null && Number.isFinite(v) ? v.toFixed(1) : '');
  for (const s of summaries) {
    lines.push(
      [
        s.ticker,
        `"${s.companyName.replace(/"/g, '""')}"`,
        s.latestPeriodLabel ?? '',
        s.isBank ? 'Yes' : 'No',
        fmt(s.cfoCr),
        fmt(s.capexCr),
        fmt(s.fcfCr),
        fmt(s.cfoToEbitdaPct),
        fmt(s.cfoToPatPct),
        fmt(s.avg3yCfoToPatPct),
        fmt(s.fcfToPatPct),
        fmt(s.fcfMarginPct),
        fmt(s.debtorDays),
        fmt(s.inventoryDays),
        fmt(s.daysPayable),
        fmt(s.cashConversionCycle),
        fmt(s.cccDeltaYoy),
        fmt(s.workingCapitalDays),
        fmt(s.wcDeltaYoy),
      ].join(','),
    );
  }
  return lines.join('\n');
}
