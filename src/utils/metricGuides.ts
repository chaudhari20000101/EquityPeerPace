import type {
  BuiltInMetricKey,
  CustomFormulaMetric,
  MetricCategory,
  MetricDefinition,
  MetricKey,
} from '../types/financial.ts';

export interface MetricGuide {
  what: string;
  peerCheck: string;
  direction: string;
}

/**
 * Plain-English analytical guide for every chartable financial parameter across all built-in categories.
 * Every BuiltInMetricKey is strictly type-checked so no dropdown option is ever missing a hover guide.
 */
export const METRIC_GUIDES: Record<BuiltInMetricKey, MetricGuide> = {
  // Market
  stock_price: {
    what: 'Split-adjusted weekly closing share price in INR.',
    peerCheck:
      'Compare relative % returns (Fair Comparison mode) rather than raw rupee price, as share counts and face values differ across peers.',
    direction:
      'Rising reflects positive market re-rating or earnings growth; divergence from fundamentals can signal over- or under-valuation.',
  },

  // Quarterly Results
  q_sales: {
    what: 'Total quarterly top-line sales (non-banks) or interest & fee revenue (banks/NBFCs).',
    peerCheck:
      'Compare YoY growth trajectory and seasonality across peers in the same sector; for banks, check alongside credit growth and yield.',
    direction:
      'Consistent upward growth shows demand momentum and market-share gains; flat or falling sales signals demand slowdown or pricing pressure.',
  },
  q_expenses: {
    what: 'Quarterly operating costs including raw materials, employee costs, and overheads (or operating expenses for banks).',
    peerCheck:
      'Compare expense growth relative to sales/revenue growth across peers to spot operating leverage or cost inflation.',
    direction:
      'Growing slower than sales improves margins; rising faster than sales squeezes profitability unless driven by deliberate expansion.',
  },
  q_op: {
    what: 'Quarterly Operating Profit / EBITDA (non-banks) or Financing Profit before other income (banks/NBFCs).',
    peerCheck:
      'Compare operating profit consistency across peers; for banks/NBFCs, financing profit already reflects interest costs and provisions.',
    direction:
      'Higher/rising indicates stronger core earnings power; falling points to margin compression, higher credit costs, or weaker volumes.',
  },
  q_opm: {
    what: 'Operating Profit Margin % (non-banks) or Financing Margin % (banks/NBFCs) for the quarter.',
    peerCheck:
      'Benchmark against direct peers with similar product mix; banks/NBFCs report Financing Margin % which is not comparable to non-bank OPM %.',
    direction:
      'Higher/expanding signals pricing power, better mix, or cost efficiency; narrowing warns of discounting, input inflation, or rising provisions.',
  },
  q_other_income: {
    what: 'Quarterly non-operating income such as treasury gains, dividends, fee/commission income, or exceptional items.',
    peerCheck:
      'For non-banks, check if peers rely on one-off gains to boost profit; for banks, non-interest fee income is a recurring quality driver.',
    direction:
      'Sudden spikes in non-banks often distort reported Net Profit and P/E; steady fee-driven other income in banks is generally positive.',
  },
  q_interest: {
    what: 'Quarterly interest/finance cost on debt & lease liabilities (non-banks) or interest paid on deposits & borrowings (banks/NBFCs).',
    peerCheck:
      'Compare interest burden against operating profit; for banks/NBFCs, interest is a primary cost of funds and should be read with revenue yield.',
    direction:
      'Lower/falling eases financial risk for non-banks; rising faster than earnings flags higher leverage, lease additions, or costlier funding.',
  },
  q_depreciation: {
    what: 'Quarterly non-cash depreciation and amortization on fixed assets, right-of-use store/office leases, and intangibles.',
    peerCheck:
      'Compare across asset-heavy peers (retail store rollouts, manufacturing capex) versus asset-light peers.',
    direction:
      'Rising usually follows capex or new store/lease expansion—healthy if sales catch up, but drags near-term PAT during ramp-up.',
  },
  q_pbt: {
    what: 'Quarterly Profit Before Tax after deducting expenses, interest, and depreciation and adding other income.',
    peerCheck:
      'Useful for apples-to-apples profitability comparisons across peers that face different tax regimes or carry-forward losses.',
    direction:
      'Steady growth confirms core pre-tax profitability; sharp swings may stem from interest jumps, lease depreciation, or exceptional items.',
  },
  q_tax_pct: {
    what: 'Effective income tax rate as a percentage of quarterly Profit Before Tax.',
    peerCheck:
      'Compare against India’s standard corporate rate (~25%) and peers to spot tax holidays, deferred tax credits, or loss adjustments.',
    direction:
      'Stable near statutory rates implies cleaner earnings; unusually low or negative % often reflects one-time tax credits or pre-tax losses.',
  },
  q_net_profit: {
    what: 'Quarterly bottom-line Profit After Tax (PAT) attributable after all costs, interest, depreciation, and taxes.',
    peerCheck:
      'Compare growth pace and earnings stability across peers, checking whether jumps come from core operations or Other Income.',
    direction:
      'Sustained upward trend supports compounding value; volatile or negative quarters signal margin stress, heavy expansion drag, or one-offs.',
  },
  q_eps: {
    what: 'Quarterly Earnings Per Share (Net Profit divided by equity shares) in INR.',
    peerCheck:
      'Compare EPS growth rate rather than absolute rupee EPS across peers, and check if equity dilution slowed EPS relative to Net Profit.',
    direction:
      'Rising EPS directly builds per-share intrinsic value; falling or lagging Net Profit can indicate equity dilution or profit contraction.',
  },
  q_gross_npa: {
    what: 'Percentage of total gross loans/advances classified as Non-Performing Assets (banks & NBFCs).',
    peerCheck:
      'Compare across lenders with similar loan books (secured retail/corporate vs. unsecured/MFI), as risk profiles vary widely.',
    direction:
      'Lower/falling signals strong underwriting and recoveries; rising warns of borrower stress and higher upcoming credit provisions.',
  },
  q_net_npa: {
    what: 'Non-Performing Assets as a % of net advances after subtracting loan-loss provisions already set aside (banks & NBFCs).',
    peerCheck:
      'Compare alongside Gross NPA across banking/NBFC peers to gauge both asset quality and provision coverage conservatism.',
    direction:
      'Lower/falling indicates a well-provided, clean loan book; rising means bad loans are outpacing provisions and threaten book value.',
  },

  // Profit & Loss (Yearly)
  y_sales: {
    what: 'Full-fiscal-year top-line sales (non-banks) or interest & operating revenue (banks/NBFCs).',
    peerCheck:
      'Smooths out quarterly seasonality to reveal multi-year scale and compounding pace across industry peers.',
    direction:
      'Consistent multi-year compounding shows durable demand and execution; deceleration flags market saturation or competitive share loss.',
  },
  y_expenses: {
    what: 'Full-year operating expenses across materials, staff, selling, and administrative costs.',
    peerCheck:
      'Track alongside Yearly Sales across peers to identify which business scales with better operating leverage.',
    direction:
      'Growing slower than annual revenue drives margin expansion; persistently faster growth indicates structural cost pressure.',
  },
  y_op: {
    what: 'Full-year Operating Profit / EBITDA (non-banks) or Financing Profit (banks/NBFCs).',
    peerCheck:
      'Compare multi-year core profit scale across peers without tax or capital-structure noise (for non-banks) or post-funding profit (for banks).',
    direction:
      'Steady compounding reflects resilient unit economics; stagnation or decline signals weakening competitive moat or credit-cycle drag.',
  },
  y_opm: {
    what: 'Full-year Operating Profit Margin % (non-banks) or Financing Margin % (banks/NBFCs).',
    peerCheck:
      'Compare structural margin bands across peers over a full cycle; keep bank Financing Margin % separate from non-bank OPM %.',
    direction:
      'High and stable or rising margins signal pricing power and scale benefits; multi-year erosion points to commoditization or rising costs.',
  },
  y_other_income: {
    what: 'Annual non-operating income (treasury/investment gains, exceptional items) or non-interest fee income for banks.',
    peerCheck:
      'Check as a share of Yearly PBT across peers—low reliance is cleaner for non-banks, while steady fee income strengthens banks.',
    direction:
      'Spiky years in non-banks warrant caution on earnings quality; steady growth in banking fee income diversifies revenue.',
  },
  y_interest: {
    what: 'Full-year finance/interest expense on debt and leases (non-banks) or interest paid on deposits & borrowings (banks/NBFCs).',
    peerCheck:
      'Compare against annual Operating Profit across non-bank peers; for lenders, compare against annual Revenue to judge funding spreads.',
    direction:
      'Flat or declining interest expense as profit grows lowers risk; rapidly climbing interest reduces cash buffer in slowdowns.',
  },
  y_depreciation: {
    what: 'Full-year non-cash depreciation & amortization charge on fixed assets, leases, and intangibles.',
    peerCheck:
      'Compare relative to Yearly Sales across peers to see capital intensity and lease footprint.',
    direction:
      'Steadily rising tracks ongoing capex or store/plant additions; healthy when matched by rising revenue and ROCE.',
  },
  y_pbt: {
    what: 'Full-year Profit Before Tax across all operating and financing activities.',
    peerCheck:
      'Cleanest multi-year earnings comparison across peers that have differing tax rates or prior-year tax credits.',
    direction:
      'Consistent upward slope signals healthy core business compounding; erratic swings signal cyclicality or one-off items.',
  },
  y_tax_pct: {
    what: 'Annual effective tax rate paid/provided as a percentage of Yearly PBT.',
    peerCheck:
      'Compare against peers to check tax compliance consistency and spot temporary incentives or deferred tax swings.',
    direction:
      'Steady near ~25% indicates normal taxable profitability; sudden jumps or negative figures point to one-time adjustments or losses.',
  },
  y_net_profit: {
    what: 'Full-year bottom-line Net Profit (PAT) earned for shareholders.',
    peerCheck:
      'Compare multi-year compounding speed and drawdown resilience across peers across good and weak cycles.',
    direction:
      'Higher/rising drives long-term stock returns; prolonged decline or losses erodes reserves and investor confidence.',
  },
  y_eps: {
    what: 'Full-year Earnings Per Share (INR) reported in the annual Profit & Loss statement.',
    peerCheck:
      'Compare multi-year EPS growth vs. Net Profit growth across peers to spot equity dilution from QIPs, IPOs, or ESOPs.',
    direction:
      'Consistent growth signals shareholder-friendly compounding; flat EPS despite rising PAT points to share dilution.',
  },
  y_dividend_payout: {
    what: 'Percentage of annual Net Profit distributed to shareholders as cash dividends.',
    peerCheck:
      'Compare mature cash-cow peers (higher payout) against high-growth reinvestors (low/zero payout) in the same sector.',
    direction:
      'Higher/steady suits mature cash-generative businesses; low payout is fine only if retained earnings generate high ROE/ROCE.',
  },

  // Trailing 12M (Rolling 4Q)
  ttm_sales: {
    what: 'Derived rolling sum of the last 4 reported quarterly Sales / Revenue figures.',
    peerCheck:
      'Removes quarterly seasonality so you can compare up-to-date annualized scale across peers mid-year (works for both banks and non-banks).',
    direction:
      'Smooth upward slope shows steady underlying momentum; flattening or turning down gives an early warning before annual FY results.',
  },
  ttm_op: {
    what: 'Derived rolling sum of the last 4 reported quarterly Operating / Financing Profit figures.',
    peerCheck:
      'Compare rolling annualized core profit trajectory across peers without waiting for March fiscal-year filings.',
    direction:
      'Rising confirms sustained operational momentum across four quarters; inflection downward flags margin or credit-cost headwinds early.',
  },
  ttm_net_profit: {
    what: 'Derived rolling sum of the last 4 reported quarterly Net Profit figures (includes reported other/exceptional items).',
    peerCheck:
      'Compare trailing 12-month bottom-line scale across peers, watching for any single quarter’s one-time gain dropping out 4 quarters later.',
    direction:
      'Steady rise reflects real earnings compounding; sudden cliff drops often occur when a large one-off gain rolls out of the 4Q window.',
  },
  ttm_eps: {
    what: 'Derived rolling sum of the last 4 reported quarterly "EPS in Rs" values.',
    peerCheck:
      'Compare trailing per-share earnings momentum across peers; note this uses reported GAAP/Ind-AS EPS rather than normalized EPS.',
    direction:
      'Consistent rise supports valuation multiples and stock price; negative or sharply falling TTM EPS makes P/E meaningless or spiky.',
  },

  // Balance Sheet
  bs_equity_capital: {
    what: 'Par (face) value of issued paid-up equity share capital on the balance sheet.',
    peerCheck:
      'Watch for sudden jumps across peers that signal fresh equity raises (IPO, QIP, rights) or bonus issues.',
    direction:
      'Stable implies no share dilution; rising means fresh share issuance (check if proceeds fund high-return growth or rescue debt).',
  },
  bs_reserves: {
    what: 'Accumulated retained earnings, share premium, and other reserves belonging to equity shareholders.',
    peerCheck:
      'Compare reserve growth across peers to see who compounds internal net worth without needing external equity.',
    direction:
      'Steadily rising builds book value and solvency cushion; shrinking signals cumulative losses, heavy dividends, or buybacks.',
  },
  bs_deposits: {
    what: 'Total customer deposits held on the balance sheet (primary funding base for banks).',
    peerCheck:
      'Compare deposit growth stability across banking peers—strong granular deposits support lower funding costs and steady loan growth.',
    direction:
      'Steady growth strengthens lending capacity and liquidity; slow deposit growth can constrain credit expansion or push up funding costs.',
  },
  bs_borrowings: {
    what: 'Total short- and long-term debt plus lease liabilities (non-banks) or wholesale/bond borrowings (banks/NBFCs).',
    peerCheck:
      'Compare relative to Equity/Operating Profit for non-banks; for NBFCs, borrowings are raw material for lending and must be read with spreads.',
    direction:
      'Lower/falling reduces solvency risk for non-banks; rising needs matching profit growth (or loan book growth for NBFCs) to stay safe.',
  },
  bs_other_liabilities: {
    what: 'Non-debt obligations such as trade payables, customer advances, tax provisions, and accrued liabilities.',
    peerCheck:
      'Compare against sales scale across peers—higher supplier payables or customer advances can represent free working-capital float.',
    direction:
      'Moderate growth in line with sales is normal; sudden spikes warrant checking for stretched vendor payments or legal/tax provisions.',
  },
  bs_total_liabilities: {
    what: 'Sum of equity, reserves, deposits, borrowings, and other liabilities (equals Total Assets).',
    peerCheck:
      'Shows overall balance sheet size across peers; pair with Borrowings and Reserves to see whether growth is debt- or equity-funded.',
    direction:
      'Expanding alongside rising ROE/ROCE signals healthy scaling; expanding faster than earnings signals falling asset efficiency.',
  },
  bs_fixed_assets: {
    what: 'Net tangible, intangible, and right-of-use leased assets used in operations.',
    peerCheck:
      'Compare fixed-asset turnover (Sales ÷ Fixed Assets) across peers to distinguish asset-heavy expanders from asset-light models.',
    direction:
      'Rising reflects capacity, store, or lease expansion; healthy when future sales and operating profit grow proportionally.',
  },
  bs_cwip: {
    what: 'Capital Work in Progress—capital expenditure already spent on plants, stores, or projects not yet commissioned.',
    peerCheck:
      'Compare across peers in capex-heavy sectors to spot upcoming capacity additions before they show up in revenue.',
    direction:
      'Rising signals active expansion pipeline; dropping as Fixed Assets rise indicates successful project commissioning (good), whereas stagnant CWIP can hint at delays.',
  },
  bs_investments: {
    what: 'Short- and long-term financial investments, treasury holdings, subsidiaries, or statutory bond books (SLR for banks).',
    peerCheck:
      'For non-banks, surplus investments represent cash cushion; for banks/insurers, investments form a core regulated earning asset.',
    direction:
      'Rising can reflect surplus cash generation or liquidity build-up; verify whether idle cash drags down overall ROCE/ROE.',
  },
  bs_other_assets: {
    what: 'Current & non-current assets outside fixed assets and investments—chiefly inventory, receivables, cash, or loans/advances (banks/NBFCs).',
    peerCheck:
      'For banks/NBFCs, this largely reflects the loan book; for non-banks, check whether growth comes from cash or stuck receivables/inventory.',
    direction:
      'For lenders, steady growth signals credit expansion; for non-banks, growing faster than sales can indicate working-capital buildup.',
  },
  bs_total_assets: {
    what: 'Total asset base deployed across fixed assets, investments, working capital, and loans.',
    peerCheck:
      'Compare asset base growth against revenue and profit growth across peers to judge capital efficiency (and ROA for banks/NBFCs).',
    direction:
      'Steady growth paired with strong ROCE/ROE is compounding; rapid asset bloat without profit growth destroys capital efficiency.',
  },

  // Cash Flows
  cf_operating: {
    what: 'Annual cash actually generated (or consumed) by core day-to-day business operations (CFO).',
    peerCheck:
      'Compare CFO relative to Net Profit/EBITDA across non-bank peers; for banks/NBFCs, CFO swings naturally with net loan-book disbursements.',
    direction:
      'Higher/rising and tracking or exceeding Net Profit confirms real cash earnings; persistently negative CFO in non-banks is a major red flag.',
  },
  cf_investing: {
    what: 'Annual net cash flow from capex (buying/selling fixed assets), acquisitions, and financial investments.',
    peerCheck:
      'Compare capex intensity across peers to see who is reinvesting aggressively for future growth versus harvesting mature assets.',
    direction:
      'Negative (outflow) is normal and healthy during disciplined expansion; positive inflows may mean asset sales or liquidating treasury.',
  },
  cf_financing: {
    what: 'Annual net cash flow from raising/repaying debt, issuing shares, paying interest/leases, and paying dividends.',
    peerCheck:
      'Compare across peers to see who funds growth internally versus repeatedly relying on external debt or equity dilution.',
    direction:
      'Negative indicates debt repayment, lease payments, or dividends/buybacks; large positive inflows show fresh borrowing or equity raises.',
  },
  cf_net: {
    what: 'Net change in cash and cash equivalents during the year (Operating + Investing + Financing cash flows).',
    peerCheck:
      'Read alongside Operating and Investing cash flows across peers rather than in isolation, as strong companies often deploy excess cash.',
    direction:
      'Positive builds cash balance; negative is benign if driven by debt payoff or high-return capex, concerning if caused by weak operations.',
  },
  cf_fcf: {
    what: 'Free Cash Flow—operating cash remaining after capital expenditures to maintain or expand the asset base.',
    peerCheck:
      'Compare FCF conversion across non-bank peers (less meaningful for growing banks/NBFCs where loan growth absorbs operating cash).',
    direction:
      'Higher/rising funds debt reduction, dividends, or self-funded growth; negative FCF during heavy capex needs careful ROCE monitoring.',
  },
  cf_cfo_ebitda: {
    what: 'Cash conversion ratio showing what percentage of Operating Profit (EBITDA) converts into Operating Cash Flow.',
    peerCheck:
      'Benchmark across non-bank peers in the same industry to spot superior working-capital discipline and earnings quality.',
    direction:
      'Higher (typically 70%–100%+) signals clean, cash-backed earnings; persistently low/falling warns of receivables or inventory lockup.',
  },

  // Ratios
  ratio_debtor_days: {
    what: 'Average number of days taken to collect cash from customers after a credit sale.',
    peerCheck:
      'Compare strictly against peers with similar B2C vs. B2B/dealer sales models (cash retail is near zero; B2B/industrial is higher).',
    direction:
      'Lower/falling improves cash flow and signals bargaining power; rising warns of looser credit terms or slow-paying customers.',
  },
  ratio_inventory_days: {
    what: 'Average number of days inventory sits before being sold.',
    peerCheck:
      'Compare across peers with similar business or retail formats, especially during aggressive store or capacity expansion.',
    direction:
      'Lower/falling usually aids cash flow and freshness; higher/rising can mean slower stock turn, heavy pre-season stocking, or obsolescence risk.',
  },
  ratio_days_payable: {
    what: 'Average number of days the company takes to pay its suppliers and vendors.',
    peerCheck:
      'Compare across peers in the same supply chain to gauge supplier bargaining power versus liquidity strain.',
    direction:
      'Moderately higher frees up working capital when backed by scale; sudden spikes alongside weak cash flow can signal delayed vendor payments.',
  },
  ratio_ccc: {
    what: 'Cash Conversion Cycle—net days cash stays tied up in operations (Debtor Days + Inventory Days − Days Payable).',
    peerCheck:
      'Compare across non-bank peers in the same sector; negative or very low CCC indicates a self-funding working-capital engine.',
    direction:
      'Lower/falling (or negative) frees up cash for growth; rising means more working capital is consumed for every rupee of sales.',
  },
  ratio_wc_days: {
    what: 'Net Working Capital Days required to fund day-to-day receivables, inventory, and operating payables relative to sales.',
    peerCheck:
      'Compare across peers with similar operating cycles (not applicable to banks/NBFCs whose balance sheet is financial assets).',
    direction:
      'Lower/falling indicates tighter, more cash-efficient operations; rising means growth requires heavier working-capital funding.',
  },
  ratio_roce: {
    what: 'Return on Capital Employed (%)—pre-tax operating return earned on total equity plus debt capital.',
    peerCheck:
      'Gold-standard capital-efficiency benchmark across non-bank peers (for banks/NBFCs, prefer ROE and ROA instead of ROCE).',
    direction:
      'Higher/rising well above cost of capital (~15%+) signals a strong moat; falling suggests lower incremental returns on new capex.',
  },
  ratio_roe: {
    what: 'Return on Equity (%)—Net Profit generated per rupee of shareholders’ equity.',
    peerCheck:
      'Key profitability gauge across both banks/NBFCs and non-banks; check alongside Borrowings so high ROE isn’t solely leverage-driven.',
    direction:
      'Higher/rising sustainably drives long-term compounding; declining ROE flags margin pressure, excess idle equity, or rising credit losses.',
  },

  // Shareholding Pattern
  shp_promoters: {
    what: 'Percentage of equity shares held by company founders, controlling families, or parent groups.',
    peerCheck:
      'Compare skin-in-the-game across peers (note many large banks and professionally run companies naturally have 0% promoter holding).',
    direction:
      'Stable or rising signals promoter confidence; steady selling warrants checking whether it is regulatory dilution (MPS) or exit pressure.',
  },
  shp_fii: {
    what: 'Percentage of equity shares held by Foreign Institutional Investors / Foreign Portfolio Investors.',
    peerCheck:
      'Compare institutional ownership depth across peers; higher FII stakes bring liquidity but can increase sensitivity to global flows.',
    direction:
      'Rising indicates growing global institutional conviction; sustained outflows can create technical price overhang even if fundamentals hold.',
  },
  shp_dii: {
    what: 'Percentage of equity shares held by Domestic Institutional Investors (Indian mutual funds, insurers, and domestic funds).',
    peerCheck:
      'Compare domestic fund sponsorship across peers—steady DII ownership often cushions stock volatility during FII selling.',
    direction:
      'Rising reflects strengthening domestic institutional accumulation; broad DII exits often follow deteriorating earnings visibility.',
  },
  shp_govt: {
    what: 'Percentage of equity shares held by Central or State Governments and government bodies.',
    peerCheck:
      'Relevant when comparing PSU companies and PSU banks against private-sector peers.',
    direction:
      'Gradual decline typically reflects government disinvestment/OFS supply; stable high stakes indicate continued sovereign backing.',
  },
  shp_public: {
    what: 'Percentage of equity shares held by retail, HNI, and non-institutional public shareholders.',
    peerCheck:
      'Read inversely with Promoter + FII + DII stakes across peers to see whether stock ownership is institutional or retail-heavy.',
    direction:
      'Falling as FII/DII rise signals institutional accumulation ("stronger hands"); surging public % during rallies can mean institutions are selling.',
  },
  shp_others: {
    what: 'Percentage of shares held by employee welfare trusts, ESOP trusts, or non-promoter non-public categories.',
    peerCheck:
      'Usually minimal across peers; check only if meaningful employee-trust holdings exist.',
    direction:
      'Generally neutral; small gradual reductions typically reflect ESOP exercises or trust distributions.',
  },
  shp_shareholders: {
    what: 'Total count of registered equity shareholders at the end of each quarter.',
    peerCheck:
      'Compare retail participation trends across peers—useful as a sentiment/crowding indicator alongside Public %.',
    direction:
      'Sharp surge during price declines often signals retail buying from exiting institutions; gradual consolidation can precede steadier trends.',
  },

  // Valuation
  hist_pe: {
    what: 'Derived weekly Price-to-Earnings ratio (Weekly Close ÷ Rolling 4Q reported EPS).',
    peerCheck:
      'Compare valuation multiples alongside EPS growth and ROE across peers; note reported EPS includes one-offs and may differ from Screener’s normalized P/E.',
    direction:
      'Lower relative to growth and history suggests cheaper valuation (unless earnings are peaking); rising faster than EPS signals multiple expansion.',
  },
  val_q_pe: {
    what: 'Derived quarterly snapshot P/E (Price near lagged quarter report date ÷ Rolling 4Q reported EPS).',
    peerCheck:
      'Cleaner quarter-by-quarter multiple check across peers aligned directly to each earnings release.',
    direction:
      'Falling P/E with rising EPS signals healthy growth digestion; spiking P/E often precedes either rapid profit recovery or valuation risk.',
  },
  val_q_ev_ebitda: {
    what: 'Derived quarterly Enterprise Value ÷ Rolling 4Q Operating Profit (EBITDA), accounting for debt.',
    peerCheck:
      'Preferred over P/E when comparing non-bank peers with different debt levels or heavy lease/depreciation; not meaningful for banks/NBFCs.',
    direction:
      'Lower/falling indicates a more attractive enterprise valuation (or debt reduction); rising signals re-rating or slowing operating profit.',
  },
  val_q_pb: {
    what: 'Derived quarterly Price-to-Book ratio (Market Cap ÷ Balance Sheet Equity Capital + Reserves).',
    peerCheck:
      'Primary valuation yardstick for banks, NBFCs, and asset-heavy cyclicals—always judge P/B relative to sustainable ROE.',
    direction:
      'Higher P/B is justified only by structurally higher ROE and cleaner asset quality; falling toward/below 1x signals deep value or balance-sheet stress.',
  },
  val_q_mcap_sales: {
    what: 'Derived quarterly Market Cap ÷ Rolling 4Q Sales / Revenue (Price-to-Sales multiple).',
    peerCheck:
      'Useful for comparing high-growth, early-stage, or temporarily low-margin non-bank peers where P/E is distorted—always weigh against OPM %.',
    direction:
      'Lower suggests cheaper revenue valuation; rising requires expanding margins or faster growth to stay sustainable.',
  },
  val_fwd_pe: {
    what: 'Current stock price divided by guided forward EPS (or Market Cap ÷ guided PAT) shown as Low / Mid / High bounds extending from trailing TTM P/E.',
    peerCheck:
      'Lets you compare what each peer trades at on FY+1E / FY+2E management-guided earnings rather than just backward TTM numbers.',
    direction:
      'Steeper compression from trailing P/E to Forward P/E indicates faster earnings compounding implied by guidance; check Credibility before paying up.',
  },
  val_fwd_ev_ebitda: {
    what: 'Current Enterprise Value (Market Cap + Debt) divided by guided forward EBITDA (Operating Profit), extended from trailing TTM EV/EBITDA.',
    peerCheck:
      'Preferred forward multiple for capital-intensive or debt-carrying non-bank peers; automatically omitted for banks and NBFCs.',
    direction:
      'Lower forward EV/EBITDA reflects EBITDA growth and/or guided deleveraging compressing the enterprise multiple over the guidance horizon.',
  },
};

export function getMetricGuide(
  key: MetricKey,
  customMetrics: CustomFormulaMetric[] = [],
): MetricGuide {
  if (!key.startsWith('custom_')) {
    return METRIC_GUIDES[key as BuiltInMetricKey];
  }
  const custom = customMetrics.find((m) => m.key === key);
  if (custom) {
    return {
      what: custom.description?.trim()
        ? `${custom.description.trim()} (Formula: ${custom.formula})`
        : `Custom ratio evaluated across every aligned weekly slot using formula: ${custom.formula}.`,
      peerCheck:
        'Each peer evaluates the exact same formula on its native weekly and Screener statements, making cross-company comparisons apples-to-apples.',
      direction:
        'Compare absolute ratio levels or switch on Fair Comparison % to see which peer improved fastest over the selected window.',
    };
  }
  return {
    what: 'User-defined custom formula ratio evaluated over synchronized weekly peer series.',
    peerCheck: 'Evaluates cleanly across every peer that has values for all referenced formula inputs.',
    direction: 'Use alongside P/E, EV/EBITDA, or growth panes to spot valuation-vs-fundamental divergence.',
  };
}

export interface MetricCategoryGroup {
  category: MetricCategory;
  options: MetricDefinition[];
}

/**
 * Filters grouped chart metric categories by label, shortLabel, or category name.
 * Returns only non-empty category groups preserving original category ordering.
 */
export function filterMetricCategories(
  groups: MetricCategoryGroup[],
  rawQuery: string,
): MetricCategoryGroup[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return groups;

  const tokens = query.split(/\s+/).filter(Boolean);
  const filtered: MetricCategoryGroup[] = [];

  for (const group of groups) {
    const categoryLower = group.category.toLowerCase();
    const matchedOptions = group.options.filter((opt) => {
      const haystack = `${opt.label} ${opt.shortLabel} ${categoryLower}`.toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
    if (matchedOptions.length > 0) {
      filtered.push({
        category: group.category,
        options: matchedOptions,
      });
    }
  }

  return filtered;
}

export type MetricNavDirection =
  | 'next'
  | 'prev'
  | 'first'
  | 'last'
  | 'pageDown'
  | 'pageUp';

/**
 * Computes the next highlighted MetricKey for keyboard navigation inside
 * the searchable metric dropdown list.
 */
export function getNextMetricOptionKey(
  options: MetricDefinition[],
  currentKey: MetricKey | null,
  direction: MetricNavDirection,
  pageStep = 6,
): MetricKey | null {
  const len = options.length;
  if (len === 0) return null;

  if (direction === 'first') return options[0].key;
  if (direction === 'last') return options[len - 1].key;

  const currentIdx = currentKey
    ? options.findIndex((opt) => opt.key === currentKey)
    : -1;

  if (direction === 'next') {
    const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % len;
    return options[nextIdx].key;
  }

  if (direction === 'prev') {
    const prevIdx = currentIdx < 0 ? len - 1 : (currentIdx - 1 + len) % len;
    return options[prevIdx].key;
  }

  if (direction === 'pageDown') {
    const baseIdx = currentIdx < 0 ? 0 : currentIdx;
    return options[Math.min(len - 1, baseIdx + pageStep)].key;
  }

  // pageUp
  const baseIdx = currentIdx < 0 ? len - 1 : currentIdx;
  return options[Math.max(0, baseIdx - pageStep)].key;
}

