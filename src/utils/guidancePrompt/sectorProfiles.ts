import type { CompanyPeerData } from '../../types/financial.ts';
import { findRowByKeywords } from '../valuation.ts';
import type { PeerSectorProfile, PromptSectorArchetype } from './promptTypes.ts';

export function detectPeerSectorProfile(peer: CompanyPeerData): PeerSectorProfile {
  const ticker = peer.ticker.toUpperCase();
  const textBlob = [
    ticker,
    peer.companyName,
    peer.screener.basicIndustry ?? '',
  ]
    .join(' ')
    .toLowerCase();

  const hasFinancingMargin = Boolean(
    findRowByKeywords(peer.screener.quarters, ['financing margin %', 'financing profit']),
  );
  const hasDeposits = Boolean(findRowByKeywords(peer.screener.balanceSheet, ['deposits']));
  const hasGrossNpa = Boolean(findRowByKeywords(peer.screener.quarters, ['gross npa %', 'gross npa']));

  const capitalMarketsTickers = new Set([
    'BSE',
    'MCX',
    'CDSL',
    'CAMS',
    'KFINTECH',
    'ANGELONE',
    'IEX',
    'MOTILALOFS',
    'HDFCAMC',
    'NAM-INDIA',
    'UTIAMC',
    '360ONE',
    'NUVAMA',
    'ANANDRATHI',
    'PRUDENT',
  ]);

  const isCapitalMarkets =
    capitalMarketsTickers.has(ticker) ||
    /(exchange|depository|broking|asset management|\bamc\b|wealth|clearing|mutual fund|registrar|capital market)/i.test(
      textBlob,
    );

  if (isCapitalMarkets && !hasDeposits && !hasGrossNpa) {
    return getSectorProfileByArchetype('capital_markets');
  }

  const isBankOrNbfc =
    hasFinancingMargin ||
    hasDeposits ||
    hasGrossNpa ||
    /(bank|nbfc|housing finance|microfinance|finserv|lending|credit|bajaj finance|chola|shriram fin|muthoot|manappuram)/i.test(
      textBlob,
    );

  if (isBankOrNbfc) {
    return getSectorProfileByArchetype('banks_nbfc');
  }

  const isRetail =
    /(retail|apparel|fashion|footwear|jewel|supermarket|hypermarket|qsr|restaurant|mall|Trent|DMART|VMART|V2RETAIL|ABFRL|VEDL|KALYANKJIL|TITAN|JUBLFOOD|DEVYANI|METROBRAND|BATAINDIA|RELAXO|ETHOS)/i.test(
      textBlob,
    );

  if (isRetail) {
    return getSectorProfileByArchetype('retail');
  }

  const isItTech =
    /(software|it services|it consulting|tech services|saas|bpo|digital|infotech|infosys|tcs|wipro|hcltech|techm|ltim|coforge|persistent|kpit|tataelxsi|mphasis|cyient)/i.test(
      textBlob,
    );

  if (isItTech) {
    return getSectorProfileByArchetype('it_tech');
  }

  const isManufacturing =
    Boolean(findRowByKeywords(peer.screener.ratios, ['inventory days'])) ||
    /(pharma|chemical|auto|ems|electronic|cement|steel|metal|textile|engineering|capital goods|machinery|defense|defence|aerospace|solar|power|infra|cable|polymer|wire|hospital|healthcare|dixon|amber|kaynes|polycab|kei|piind|navin|upl|sunpharma|cipla|drreddy|maruti|tatamotors|bharatforg)/i.test(
      textBlob,
    );

  if (isManufacturing) {
    return {
      ...getSectorProfileByArchetype('manufacturing'),
      label: 'Manufacturing, Pharma & Industrials',
    };
  }

  return getSectorProfileByArchetype('general');
}

export function getSectorProfileByArchetype(archetype: PromptSectorArchetype): PeerSectorProfile {
  switch (archetype) {
    case 'capital_markets':
      return {
        archetype: 'capital_markets',
        label: 'Capital Markets & Exchanges',
        driverSector: 'general',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex'],
        metricsGuidanceLine:
          'sales (Operating Revenue), opm (EBITDA/Operating Margin %), ebitda, net_profit (PAT), eps, capex (Tech / Co-lo Capex)',
        driverExamples:
          'ADTO / option premium & contract volume growth, transaction fee realization, market share %, active accounts/clients, co-location racks, tech capex',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: 'mid-teens revenue growth',
        sampleLow: 14,
        sampleHigh: 16,
        sampleQuote: 'Transaction and co-location momentum supports mid-teens topline growth.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided OPM % from Q3 concall.',
        sampleDriverName: 'Co-location Racks & Tech Capex',
        sampleDriverValue: '350-400 racks / FY capex as guided',
        sampleDriverMetrics: ['sales', 'capex'],
        sampleDriverNote: 'Additional racks & platform capacity drive recurring transaction & connectivity fees.',
      };
    case 'banks_nbfc':
      return {
        archetype: 'banks_nbfc',
        label: 'Banks & NBFCs',
        driverSector: 'it_banks',
        priorityMetrics: ['sales', 'opm', 'net_profit', 'eps', 'gross_npa', 'net_npa', 'borrowings'],
        metricsGuidanceLine:
          'sales (NII / Total Income), opm (NIM / Financing Margin %), net_profit (PAT), eps, gross_npa (GNPA %), net_npa (NNPA %), borrowings',
        driverExamples:
          'AUM / Loan book growth %, NIM bps guidance, Credit cost %, CASA ratio %, Branch expansion',
        sampleMetric: 'opm',
        sampleValueType: 'margin_pct',
        sampleRawPhrase: '3.4-3.6% NIM range',
        sampleLow: 3.4,
        sampleHigh: 3.6,
        sampleQuote: 'Management guided NIM to hold in the 3.4-3.6% band.',
        sampleDerivedPeriodMetric: 'net_profit',
        sampleDerivedBasis: 'Only if loan growth + NIM + credit cost were explicitly stated.',
        sampleDriverName: 'AUM / Loan Growth & Credit Cost',
        sampleDriverValue: '16-18% AUM growth; <1.0% credit cost',
        sampleDriverMetrics: ['sales', 'gross_npa', 'net_npa'],
        sampleDriverNote: 'Loan growth with disciplined underwriting drives NII while containing credit costs.',
      };
    case 'retail':
      return {
        archetype: 'retail',
        label: 'Retail, QSR & Consumer',
        driverSector: 'retail',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'capex', 'inventory_days'],
        metricsGuidanceLine:
          'sales, opm (OPM %), ebitda, net_profit, eps, capex, inventory_days',
        driverExamples:
          'Net store additions, SSSG % (Same-Store Sales Growth), retail area sq. ft. added, store capex & payback',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: '20-25% revenue growth',
        sampleLow: 20,
        sampleHigh: 25,
        sampleQuote: 'Targeting 20-25% revenue growth led by network expansion and steady SSSG.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided OPM % from earnings call.',
        sampleDriverName: 'Net Store Additions & SSSG',
        sampleDriverValue: 'Guided annual net store additions & SSSG %',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'New stores scale revenue while operating leverage lifts store-level EBITDA margins.',
      };
    case 'it_tech':
      return {
        archetype: 'it_tech',
        label: 'IT Services & Tech',
        driverSector: 'it_banks',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps'],
        metricsGuidanceLine:
          'sales (Constant-Currency Revenue growth %), opm (EBIT / Operating Margin %), net_profit, eps',
        driverExamples:
          'Deal TCV ($M/$B), utilization %, net headcount addition / attrition %, BFSI/discretionary demand commentary',
        sampleMetric: 'opm',
        sampleValueType: 'margin_pct',
        sampleRawPhrase: '20-22% EBIT margin band',
        sampleLow: 20,
        sampleHigh: 22,
        sampleQuote: 'Reiterated full-year operating margin band of 20-22%.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided CC sales growth x guided EBIT margin %.',
        sampleDriverName: 'Deal TCV & Utilization',
        sampleDriverValue: 'Guided quarterly TCV / target utilization %',
        sampleDriverMetrics: ['sales', 'opm'],
        sampleDriverNote: 'Large-deal ramp-ups convert TCV backlog into revenue while utilization cushions margins.',
      };
    case 'pharma_healthcare':
      return {
        archetype: 'pharma_healthcare',
        label: 'Pharma, APIs & Hospitals',
        driverSector: 'manufacturing',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex'],
        metricsGuidanceLine:
          'sales (US/India/Export Revenue), opm (EBITDA Margin %), ebitda, net_profit, eps, capex (R&D / Bed Expansion / Plant Capex)',
        driverExamples:
          'US ANDA launches & specialty pipeline, India IPM outperformance, R&D % of sales, ARPOB & occupancy % (hospitals), bed additions, USFDA status',
        sampleMetric: 'opm',
        sampleValueType: 'margin_pct',
        sampleRawPhrase: '26-28% EBITDA margin guidance',
        sampleLow: 26,
        sampleHigh: 28,
        sampleQuote: 'Expect full-year EBITDA margins in the 26-28% band on specialty mix.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided EBITDA margin %.',
        sampleDriverName: 'Specialty Launches & R&D Spend',
        sampleDriverValue: '10-12 ANDA launches; R&D at 7-8% of sales',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'Higher-margin specialty/chronic mix and bed utilization drive operating leverage.',
      };
    case 'fmcg_staples':
      return {
        archetype: 'fmcg_staples',
        label: 'FMCG & Consumer Staples',
        driverSector: 'retail',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps'],
        metricsGuidanceLine:
          'sales (Underlying Volume + Price Growth %), opm (EBITDA / Gross Margin %), ebitda, net_profit, eps',
        driverExamples:
          'Underlying volume growth (UVG %), rural vs urban demand recovery, price/mix hikes, A&P spend % of sales, distribution reach / direct outlets',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: 'mid-to-high single-digit volume growth',
        sampleLow: 5,
        sampleHigh: 8,
        sampleQuote: 'Rural recovery supports mid-to-high single-digit volume growth in H2.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided EBITDA margin %.',
        sampleDriverName: 'Volume Growth & A&P Spend',
        sampleDriverValue: 'Mid-single-digit UVG; steady A&P intensity',
        sampleDriverMetrics: ['sales', 'opm'],
        sampleDriverNote: 'Stable commodity costs protect gross margins while A&P drives share gains.',
      };
    case 'auto_mobility':
      return {
        archetype: 'auto_mobility',
        label: 'Auto & Auto Ancillaries',
        driverSector: 'manufacturing',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex'],
        metricsGuidanceLine:
          'sales (Volume / Content-per-Vehicle Growth), opm (EBITDA Margin %), ebitda, net_profit, eps, capex (EV / Tooling Capex)',
        driverExamples:
          'OEM wholesale/retail volume growth %, EV penetration & order book, export recovery, raw material pass-through, capacity utilization %',
        sampleMetric: 'capex',
        sampleValueType: 'absolute_cr',
        sampleRawPhrase: '₹1,200-1,400 Cr EV & capacity capex',
        sampleLow: 1200,
        sampleHigh: 1400,
        sampleQuote: 'Planned ₹1,200-1,400 Cr capex focused on EV platforms and tooling.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided volume/sales growth x guided EBITDA margin %.',
        sampleDriverName: 'EV Order Book & Volume Growth',
        sampleDriverValue: 'Double-digit EV order ramp-up & export mix',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'Rising content per vehicle and operating leverage lift EBITDA per unit.',
      };
    case 'infra_energy':
      return {
        archetype: 'infra_energy',
        label: 'Infra, Power & Capital Goods',
        driverSector: 'manufacturing',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings'],
        metricsGuidanceLine:
          'sales (Execution / Billing Growth %), opm (EBITDA Margin %), ebitda, net_profit, eps, capex (GW / Capacity Capex), borrowings (Net Debt)',
        driverExamples:
          'Order book & book-to-bill ratio, annual order inflow guidance (₹ Cr), execution pace, GW/MW commissioning timeline, working capital days',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: '18-22% revenue execution growth',
        sampleLow: 18,
        sampleHigh: 22,
        sampleQuote: 'Strong order backlog underpins 18-22% execution growth for FY27.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided execution growth x guided EBITDA margin %.',
        sampleDriverName: 'Order Inflow & Backlog',
        sampleDriverValue: 'Guided order inflow & book-to-bill > 2.5x',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'Multi-year order backlog offers high revenue visibility and project margin stability.',
      };
    case 'manufacturing':
      return {
        archetype: 'manufacturing',
        label: 'Manufacturing & Chemicals',
        driverSector: 'manufacturing',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings', 'inventory_days'],
        metricsGuidanceLine:
          'sales, opm (OPM %), ebitda, net_profit, eps, capex (Capex/CWIP ₹ Cr), borrowings, inventory_days',
        driverExamples:
          'Order book (₹ Cr), capacity utilization %, planned capex & asset turn, new plant/line commissioning timeline',
        sampleMetric: 'capex',
        sampleValueType: 'absolute_cr',
        sampleRawPhrase: '₹450-500 Cr planned FY capex',
        sampleLow: 450,
        sampleHigh: 500,
        sampleQuote: 'Committed ₹450-500 Cr capex for brownfield capacity expansion.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided OPM % from Q3 concall.',
        sampleDriverName: 'Order Book & Capacity Expansion',
        sampleDriverValue: 'Guided capacity utilization / order inflow',
        sampleDriverMetrics: ['sales', 'opm', 'capex'],
        sampleDriverNote: 'Higher plant utilization & new line commissioning drive revenue and fixed-cost absorption.',
      };
    default:
      return {
        archetype: 'general',
        label: 'General / Diversified',
        driverSector: 'general',
        priorityMetrics: ['sales', 'opm', 'ebitda', 'net_profit', 'eps', 'capex', 'borrowings'],
        metricsGuidanceLine:
          'sales, opm, ebitda, net_profit, eps, capex, borrowings (only where explicitly guided)',
        driverExamples:
          'Volume growth %, realization/mix commentary, capacity expansion, order book, margin drivers',
        sampleMetric: 'sales',
        sampleValueType: 'growth_pct',
        sampleRawPhrase: '15-18% revenue growth',
        sampleLow: 15,
        sampleHigh: 18,
        sampleQuote: 'Management expects 15-18% revenue growth supported by core volume demand.',
        sampleDerivedPeriodMetric: 'ebitda',
        sampleDerivedBasis: 'Guided sales growth x guided OPM % from earnings call.',
        sampleDriverName: 'Core Volume & Margin Drivers',
        sampleDriverValue: 'Explicitly guided operational volume or capex range',
        sampleDriverMetrics: ['sales', 'opm'],
        sampleDriverNote: 'Explains how management-stated operational drivers flow into P&L metrics.',
      };
  }
}
