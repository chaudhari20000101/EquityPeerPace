import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CompanyPeerData, ManagementGuidance } from '../types/financial.ts';
import { getScatterMetricValue } from './valuationScenarios/scatterMetricValue.ts';

function makePeer(overrides: Partial<CompanyPeerData> = {}): CompanyPeerData {
  return {
    ticker: 'ACME',
    companyName: 'Acme Corp',
    exchange: 'NSE',
    sector: 'Retail',
    color: '#2563eb',
    latestPrice: 1000,
    fetchedAt: '2026-04-01T00:00:00.000Z',
    priceHistory: [],
    screener: {
      sourceType: 'consolidated',
      basicIndustry: 'Retail',
      topRatios: {
        currentPrice: 1000,
        marketCapCr: 10000,
        stockPE: 40,
        bookValue: 200,
        dividendYieldPct: 0.5,
        rocePct: 24.44,
        roePct: 19.66,
      },
      quarters: {
        columns: ['Dec 2024', 'Mar 2025', 'Jun 2025', 'Sep 2025', 'Dec 2025', 'Mar 2026'],
        rows: [
          { label: 'Sales', values: [180, 200, 220, 240, 260, 280] },
          { label: 'Operating Profit', values: [36, 40, 44, 48, 52, 56] },
          { label: 'OPM %', values: [20, 20, 20, 20, 20, 20] },
          { label: 'Net Profit', values: [18, 20, 22, 24, 26, 28] },
          { label: 'EPS in Rs', values: [5, 6, 6.5, 7, 7.5, 9] },
        ],
      },
      profitLoss: {
        columns: ['Mar 2022', 'Mar 2023', 'Mar 2024', 'Mar 2025', 'Mar 2026'],
        rows: [
          { label: 'Sales', values: [500, 600, 720, 864, 1000] },
          { label: 'Operating Profit', values: [100, 120, 144, 172.8, 200] },
          { label: 'OPM %', values: [20, 20, 20, 20, 20] },
          { label: 'Net Profit', values: [50, 60, 72, 86.4, 100] },
          { label: 'EPS in Rs', values: [15, 18, 21.6, 25.9, 30] },
        ],
      },
      balanceSheet: { columns: [], rows: [] },
      cashFlow: { columns: [], rows: [] },
      ratios: { columns: [], rows: [] },
      shareholding: { columns: [], rows: [] },
    },
    ...overrides,
  } as CompanyPeerData;
}

function makeGuidance(entries: ManagementGuidance['entries']): ManagementGuidance {
  return {
    ticker: 'ACME',
    companyName: 'Acme Corp',
    horizonLabel: 'FY27E',
    targets: {
      salesGrowthPct: null,
      opmPct: null,
      netProfitGrowthPct: null,
      epsTarget: null,
    },
    entries,
    drivers: [],
    statements: [],
    sources: [],
    sourceSummary: 'Test',
    extractedAt: '2026-04-01T00:00:00.000Z',
  };
}

describe('getScatterMetricValue', () => {
  it('computes TTM multiples, return ratios, and outlier bounds accurately', () => {
    const peer = makePeer();
    assert.equal(getScatterMetricValue(peer, 'ttm_pe', null), 40);
    assert.equal(getScatterMetricValue(peer, 'pb', null), 5);
    assert.equal(getScatterMetricValue(peer, 'mcap_sales', null), 10);
    assert.equal(getScatterMetricValue(peer, 'opm_pct', null), 20);
    assert.equal(getScatterMetricValue(peer, 'roe_pct', null), 19.7);
    assert.equal(getScatterMetricValue(peer, 'roce_pct', null), 24.4);

    // Outlier P/E >= 500 is filtered out -> falls back to CMP / TTM EPS = 1000 / 30 = 33.33
    const outlierPeer = makePeer({
      screener: {
        ...makePeer().screener,
        topRatios: { ...makePeer().screener.topRatios, stockPE: 650 },
      },
    });
    assert.equal(getScatterMetricValue(outlierPeer, 'ttm_pe', null), 33.33);
  });

  it('derives 3Y CAGRs and forward growth from growth_pct or absolute_cr guidance', () => {
    const peer = makePeer();
    assert.equal(getScatterMetricValue(peer, 'sales_cagr_3y', null), 18.6);
    assert.equal(getScatterMetricValue(peer, 'profit_cagr_3y', null), 18.6);
    assert.equal(getScatterMetricValue(peer, 'fwd_sales_growth', null), null);
    assert.equal(getScatterMetricValue(peer, 'fwd_pat_growth', null), null);

    const growthGuidance = makeGuidance([
      {
        id: 'g-sales',
        metric: 'sales',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'growth_pct',
        currentRange: { low: 14, mid: 16.4, high: 19 },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      },
      {
        id: 'g-pat',
        metric: 'net_profit',
        frequency: 'yearly',
        periodLabel: 'FY27E',
        periodEndDate: '2027-03-31',
        valueType: 'absolute_cr',
        currentRange: { low: 115, mid: 120, high: 125 },
        isHistorical: false,
        derivedFromDriverIds: [],
        revisions: [],
      },
    ]);

    assert.equal(getScatterMetricValue(peer, 'fwd_sales_growth', growthGuidance), 16.4);
    assert.equal(getScatterMetricValue(peer, 'fwd_pat_growth', growthGuidance), 20);
  });
});
