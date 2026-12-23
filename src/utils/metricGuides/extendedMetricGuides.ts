import type { MetricGuide } from './coreMetricGuides.ts';

export const EXTENDED_METRIC_GUIDES = {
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
} satisfies Record<string, MetricGuide>;
