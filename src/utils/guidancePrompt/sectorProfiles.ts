import type { CompanyPeerData } from '../../types/financial.ts';
import { findRowByKeywords } from '../valuation.ts';
import type { PeerSectorProfile } from './promptTypes.ts';
import { getSectorProfileByArchetype } from './sectorProfileCatalog.ts';

export { getSectorProfileByArchetype } from './sectorProfileCatalog.ts';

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
