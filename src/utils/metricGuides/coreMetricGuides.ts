export interface MetricGuide {
  what: string;
  peerCheck: string;
  direction: string;
}

export const CORE_METRIC_GUIDES = {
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
} satisfies Record<string, MetricGuide>;
