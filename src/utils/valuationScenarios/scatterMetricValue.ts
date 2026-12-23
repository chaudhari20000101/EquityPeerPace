import type { CompanyPeerData, ManagementGuidance } from '../../types/financial.ts';
import { computePeerForwardValuation } from '../guidance.ts';
import { computeTrailingEvEbitda, getLatestTtmBaseline } from '../valuation.ts';
import {
  computeAnnualCagrPct,
  getCurrentPrice,
  round1,
  round2,
  type ScatterMetricId,
} from './scatterQuadrant.ts';

export function getScatterMetricValue(
  peer: CompanyPeerData,
  metric: ScatterMetricId,
  guidance: ManagementGuidance | null,
): number | null {
  const baseline = getLatestTtmBaseline(peer);
  const r = peer.screener.topRatios;
  const cmp = getCurrentPrice(peer);
  const mcap =
    r.marketCapCr !== null && Number.isFinite(r.marketCapCr) && r.marketCapCr > 0
      ? r.marketCapCr
      : null;

  switch (metric) {
    case 'ttm_pe': {
      if (r.stockPE !== null && Number.isFinite(r.stockPE) && r.stockPE > 0 && r.stockPE < 500) {
        return round2(r.stockPE);
      }
      if (cmp !== null && baseline.eps !== null && baseline.eps > 0.05) {
        const pe = cmp / baseline.eps;
        return pe > 0 && pe < 500 ? round2(pe) : null;
      }
      return null;
    }
    case 'fwd_pe': {
      const fwd = computePeerForwardValuation(peer, guidance);
      const val = fwd.forwardPe?.mid ?? null;
      return val !== null && Number.isFinite(val) && val > 0 && val < 500 ? round2(val) : null;
    }
    case 'ev_ebitda': {
      const val = computeTrailingEvEbitda(peer);
      return val !== null && Number.isFinite(val) && val > 0 && val < 250 ? round2(val) : null;
    }
    case 'fwd_ev_ebitda': {
      const fwd = computePeerForwardValuation(peer, guidance);
      const val = fwd.forwardEvEbitda?.mid ?? null;
      return val !== null && Number.isFinite(val) && val > 0 && val < 250 ? round2(val) : null;
    }
    case 'pb': {
      if (cmp !== null && r.bookValue !== null && r.bookValue > 0.05) {
        const pb = cmp / r.bookValue;
        return pb > 0 && pb < 100 ? round2(pb) : null;
      }
      return null;
    }
    case 'mcap_sales': {
      if (mcap !== null && baseline.sales !== null && baseline.sales > 0) {
        const val = mcap / baseline.sales;
        return val > 0 && val < 150 ? round2(val) : null;
      }
      return null;
    }
    case 'sales_growth_yoy': {
      if (baseline.sales !== null && baseline.priorSales !== null && baseline.priorSales > 0) {
        const g = ((baseline.sales - baseline.priorSales) / baseline.priorSales) * 100;
        return Number.isFinite(g) && Math.abs(g) < 500 ? round1(g) : null;
      }
      return null;
    }
    case 'sales_cagr_3y':
      return computeAnnualCagrPct(peer, ['sales', 'revenue'], 3);
    case 'fwd_sales_growth': {
      if (!guidance) return null;
      const entry = guidance.entries
        .filter((e) => !e.isHistorical && e.frequency === 'yearly' && e.metric === 'sales' && e.valueType === 'growth_pct')
        .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))[0];
      if (entry) return round1(entry.currentRange.mid);
      const absEntry = guidance.entries
        .filter((e) => !e.isHistorical && e.frequency === 'yearly' && e.metric === 'sales' && e.valueType === 'absolute_cr')
        .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))[0];
      if (absEntry && baseline.sales !== null && baseline.sales > 0) {
        return round1(((absEntry.currentRange.mid - baseline.sales) / baseline.sales) * 100);
      }
      return null;
    }
    case 'profit_growth_yoy': {
      if (baseline.netProfit !== null && baseline.priorNetProfit !== null && baseline.priorNetProfit > 0) {
        const g = ((baseline.netProfit - baseline.priorNetProfit) / baseline.priorNetProfit) * 100;
        return Number.isFinite(g) && Math.abs(g) < 500 ? round1(g) : null;
      }
      return null;
    }
    case 'profit_cagr_3y':
      return computeAnnualCagrPct(peer, ['net profit'], 3);
    case 'fwd_pat_growth': {
      if (!guidance) return null;
      const entry = guidance.entries
        .filter((e) => !e.isHistorical && e.frequency === 'yearly' && e.metric === 'net_profit' && e.valueType === 'growth_pct')
        .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))[0];
      if (entry) return round1(entry.currentRange.mid);
      const absEntry = guidance.entries
        .filter((e) => !e.isHistorical && e.frequency === 'yearly' && e.metric === 'net_profit' && e.valueType === 'absolute_cr')
        .sort((a, b) => a.periodEndDate.localeCompare(b.periodEndDate))[0];
      if (absEntry && baseline.netProfit !== null && baseline.netProfit > 0) {
        return round1(((absEntry.currentRange.mid - baseline.netProfit) / baseline.netProfit) * 100);
      }
      return null;
    }
    case 'opm_pct':
      return baseline.opmPct !== null && Number.isFinite(baseline.opmPct) ? round1(baseline.opmPct) : null;
    case 'roe_pct':
      return r.roePct !== null && Number.isFinite(r.roePct) ? round1(r.roePct) : null;
    case 'roce_pct':
      return r.rocePct !== null && Number.isFinite(r.rocePct) ? round1(r.rocePct) : null;
  }
}
