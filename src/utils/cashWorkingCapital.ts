import type { CompanyPeerData } from '../types/financial.ts';
import {
  findRowByKeywords,
  isBankOrFinancePeer,
  parsePeriodEndMs,
} from './valuation.ts';

export interface PeerCashConversionYearPoint {
  periodLabel: string;
  periodMs: number;
  salesCr: number | null;
  ebitdaCr: number | null;
  patCr: number | null;
  cfoCr: number | null;
  capexCr: number | null;
  fcfCr: number | null;
  cfoToEbitdaPct: number | null;
  cfoToPatPct: number | null;
  fcfToPatPct: number | null;
  fcfMarginPct: number | null;
  debtorDays: number | null;
  inventoryDays: number | null;
  daysPayable: number | null;
  cashConversionCycle: number | null;
  workingCapitalDays: number | null;
}

export interface PeerCashConversionSummary {
  ticker: string;
  companyName: string;
  peerIndex: number;
  isBank: boolean;
  latestPeriodLabel: string | null;
  salesCr: number | null;
  ebitdaCr: number | null;
  patCr: number | null;
  cfoCr: number | null;
  capexCr: number | null;
  fcfCr: number | null;
  cfoToEbitdaPct: number | null;
  cfoToPatPct: number | null;
  fcfToPatPct: number | null;
  fcfMarginPct: number | null;
  avg3yCfoToPatPct: number | null;
  debtorDays: number | null;
  inventoryDays: number | null;
  daysPayable: number | null;
  cashConversionCycle: number | null;
  cccDeltaYoy: number | null;
  workingCapitalDays: number | null;
  wcDeltaYoy: number | null;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function cleanPeriodLabel(raw: string): string {
  return raw.replace(/\s*\([^)]*\)$/, '').trim();
}

function isTtmColumn(label: string): boolean {
  return /\bttm\b/i.test(label);
}

function mapAnnualRowByYear(
  columns: string[],
  values: (number | null)[] | undefined,
): Map<number, { label: string; periodMs: number; value: number }> {
  const map = new Map<number, { label: string; periodMs: number; value: number }>();
  if (!values) return map;
  for (let i = 0; i < columns.length; i++) {
    const rawCol = columns[i];
    if (!rawCol || isTtmColumn(rawCol)) continue;
    const ms = parsePeriodEndMs(rawCol);
    const val = values[i];
    if (ms === null || typeof val !== 'number' || !Number.isFinite(val)) continue;
    const yearKey = new Date(ms).getUTCFullYear();
    map.set(yearKey, { label: cleanPeriodLabel(rawCol), periodMs: ms, value: val });
  }
  return map;
}

export function computePeerCashConversionSeries(
  peer: CompanyPeerData,
): PeerCashConversionYearPoint[] {
  const { cashFlow, profitLoss, balanceSheet, ratios } = peer.screener;

  const cfoRow = findRowByKeywords(cashFlow, [
    'cash from operating activity',
    'cash from operating activities',
  ]);
  const capexRow = findRowByKeywords(cashFlow, [
    'fixed assets purchased',
    'purchase of fixed assets',
    'capital expenditure',
    'capex',
  ]);
  const fixedAssetsRow = findRowByKeywords(balanceSheet, ['fixed assets']);
  const cwipRow = findRowByKeywords(balanceSheet, ['cwip', 'capital work in progress']);

  const salesRow = findRowByKeywords(profitLoss, ['sales', 'revenue']);
  const ebitdaRow = findRowByKeywords(profitLoss, ['operating profit']);
  const patRow = findRowByKeywords(profitLoss, ['net profit']);

  const debtorRow = findRowByKeywords(ratios, ['debtor days']);
  const inventoryRow = findRowByKeywords(ratios, ['inventory days']);
  const payableRow = findRowByKeywords(ratios, ['days payable', 'payable days']);
  const cccRow = findRowByKeywords(ratios, ['cash conversion cycle']);
  const wcRow = findRowByKeywords(ratios, ['working capital days']);

  const cfoByYear = mapAnnualRowByYear(cashFlow.columns, cfoRow?.values);
  const capexByYear = mapAnnualRowByYear(cashFlow.columns, capexRow?.values);
  const faByYear = mapAnnualRowByYear(balanceSheet.columns, fixedAssetsRow?.values);
  const cwipByYear = mapAnnualRowByYear(balanceSheet.columns, cwipRow?.values);

  const salesByYear = mapAnnualRowByYear(profitLoss.columns, salesRow?.values);
  const ebitdaByYear = mapAnnualRowByYear(profitLoss.columns, ebitdaRow?.values);
  const patByYear = mapAnnualRowByYear(profitLoss.columns, patRow?.values);

  const debtorByYear = mapAnnualRowByYear(ratios.columns, debtorRow?.values);
  const inventoryByYear = mapAnnualRowByYear(ratios.columns, inventoryRow?.values);
  const payableByYear = mapAnnualRowByYear(ratios.columns, payableRow?.values);
  const cccByYear = mapAnnualRowByYear(ratios.columns, cccRow?.values);
  const wcByYear = mapAnnualRowByYear(ratios.columns, wcRow?.values);

  const allYears = new Set<number>([
    ...cfoByYear.keys(),
    ...cccByYear.keys(),
    ...wcByYear.keys(),
  ]);
  const sortedYears = Array.from(allYears).sort((a, b) => a - b);

  const points: PeerCashConversionYearPoint[] = [];

  for (const year of sortedYears) {
    const cfo = cfoByYear.get(year);
    const sales = salesByYear.get(year);
    const ebitda = ebitdaByYear.get(year);
    const pat = patByYear.get(year);
    const debtor = debtorByYear.get(year);
    const inventory = inventoryByYear.get(year);
    const payable = payableByYear.get(year);
    const ccc = cccByYear.get(year);
    const wc = wcByYear.get(year);

    // Derive Capex: prefer explicit cash flow row if available; else delta in (Fixed Assets + CWIP)
    let capexCr: number | null = null;
    const explicitCapex = capexByYear.get(year);
    if (explicitCapex) {
      capexCr = Math.abs(explicitCapex.value);
    } else {
      const faCurr = faByYear.get(year)?.value ?? null;
      const faPrev = faByYear.get(year - 1)?.value ?? null;
      if (faCurr !== null && faPrev !== null) {
        const cwipCurr = cwipByYear.get(year)?.value ?? 0;
        const cwipPrev = cwipByYear.get(year - 1)?.value ?? 0;
        const delta = faCurr + cwipCurr - (faPrev + cwipPrev);
        capexCr = Math.max(0, round1(delta));
      }
    }

    const cfoCr = cfo ? round1(cfo.value) : null;
    const fcfCr = cfoCr !== null && capexCr !== null ? round1(cfoCr - capexCr) : null;
    const salesCr = sales ? round1(sales.value) : null;
    const ebitdaCr = ebitda ? round1(ebitda.value) : null;
    const patCr = pat ? round1(pat.value) : null;

    const cfoToEbitdaPct =
      cfoCr !== null && ebitdaCr !== null && ebitdaCr > 0
        ? round1((cfoCr / ebitdaCr) * 100)
        : null;
    const cfoToPatPct =
      cfoCr !== null && patCr !== null && patCr > 0
        ? round1((cfoCr / patCr) * 100)
        : null;
    const fcfToPatPct =
      fcfCr !== null && patCr !== null && patCr > 0
        ? round1((fcfCr / patCr) * 100)
        : null;
    const fcfMarginPct =
      fcfCr !== null && salesCr !== null && salesCr > 0
        ? round1((fcfCr / salesCr) * 100)
        : null;

    const debtorDays = debtor ? round1(debtor.value) : null;
    const inventoryDays = inventory ? round1(inventory.value) : null;
    const daysPayable = payable ? round1(payable.value) : null;
    const computedCcc =
      debtorDays !== null && inventoryDays !== null && daysPayable !== null
        ? round1(debtorDays + inventoryDays - daysPayable)
        : null;
    const cashConversionCycle = ccc ? round1(ccc.value) : computedCcc;
    const workingCapitalDays = wc ? round1(wc.value) : null;

    const periodMeta = cfo ?? ccc ?? wc ?? sales;
    if (!periodMeta) continue;

    points.push({
      periodLabel: periodMeta.label,
      periodMs: periodMeta.periodMs,
      salesCr,
      ebitdaCr,
      patCr,
      cfoCr,
      capexCr: capexCr !== null ? round1(capexCr) : null,
      fcfCr,
      cfoToEbitdaPct,
      cfoToPatPct,
      fcfToPatPct,
      fcfMarginPct,
      debtorDays,
      inventoryDays,
      daysPayable,
      cashConversionCycle,
      workingCapitalDays,
    });
  }

  return points;
}

export function computePeerCashConversionSummary(
  peer: CompanyPeerData,
  peerIndex: number,
): PeerCashConversionSummary {
  const isBank = isBankOrFinancePeer(peer);
  const series = computePeerCashConversionSeries(peer);
  const latest = series.length > 0 ? series[series.length - 1] : null;
  const prev = series.length > 1 ? series[series.length - 2] : null;

  // 3Y average CFO / PAT % across the last 3 years with positive PAT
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
