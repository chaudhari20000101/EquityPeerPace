export interface PresetBasket {
  id: string;
  label: string;
  tickers: string[];
}

export const PEER_PRESETS: PresetBasket[] = [
  {
    id: 'value-retail',
    label: 'Value Retail',
    tickers: ['TRENT', 'V2RETAIL', 'VMART', 'STYLEBAAZA'],
  },
  {
    id: 'it-services',
    label: 'IT Services',
    tickers: ['TCS', 'INFY', 'HCLTECH', 'WIPRO'],
  },
  {
    id: 'diagnostics',
    label: 'Diagnostics',
    tickers: ['LALPATHLAB', 'METROPOLIS', 'THYROCARE', 'VIJAYA'],
  },
  {
    id: 'qsr',
    label: 'QSR Chains',
    tickers: ['JUBLFOOD', 'WESTLIFE', 'DEVYANI', 'SAPPHIRE'],
  },
];
