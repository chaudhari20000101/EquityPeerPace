import { sanitizeFirestoreId, timestampToIso } from './firebasePayloads.ts';
import { normalizeThesisTags } from '../utils/researchThesis.ts';

const ALLOWED_CONVICTIONS = new Set(['High', 'Medium', 'Low', 'Watchlist', 'None']);
const ALLOWED_STANCES = new Set(['Bullish', 'Neutral', 'Bearish']);

export interface SyncedStockThesisInput {
  ticker: string;
  conviction: 'High' | 'Medium' | 'Low' | 'Watchlist' | 'None';
  stance: 'Bullish' | 'Neutral' | 'Bearish';
  targetBuyPrice: number | null;
  targetExitPrice: number | null;
  thesis: string;
  catalysts: string;
  risks: string;
  tags?: string[];
}

export interface FirestoreUserStockThesisFields extends SyncedStockThesisInput {
  ownerId: string;
  tickerId: string;
  tags: string[];
}

export function sanitizeTickerDocId(ticker: string): string {
  const cleaned = ticker
    .trim()
    .toUpperCase()
    .replace(/\.(NS|BO)$/i, '')
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned.length >= 1 ? cleaned : 'UNKNOWN';
}

function clampFiniteNumberOrNull(v: unknown, min = -1000, max = 10000000): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.max(min, Math.min(max, v));
}

export function buildFirestoreUserStockThesisPayload(
  ownerId: string,
  input: SyncedStockThesisInput,
): FirestoreUserStockThesisFields {
  const cleanOwnerId = sanitizeFirestoreId(ownerId, 'user');
  const ticker = input.ticker.trim().toUpperCase().replace(/\.(NS|BO)$/i, '').slice(0, 24);
  if (!ticker) {
    throw new Error('A valid stock ticker is required to save a thesis note.');
  }
  const tickerId = sanitizeTickerDocId(ticker);
  const conviction = ALLOWED_CONVICTIONS.has(input.conviction) ? input.conviction : 'None';
  const stance = ALLOWED_STANCES.has(input.stance) ? input.stance : 'Neutral';

  return {
    ownerId: cleanOwnerId,
    tickerId,
    ticker,
    conviction: conviction as FirestoreUserStockThesisFields['conviction'],
    stance: stance as FirestoreUserStockThesisFields['stance'],
    targetBuyPrice: clampFiniteNumberOrNull(input.targetBuyPrice, 0, 10000000),
    targetExitPrice: clampFiniteNumberOrNull(input.targetExitPrice, 0, 10000000),
    thesis: (input.thesis ?? '').slice(0, 4000),
    catalysts: (input.catalysts ?? '').slice(0, 2000),
    risks: (input.risks ?? '').slice(0, 2000),
    tags: normalizeThesisTags(input.tags),
  };
}

export function hydrateUserStockThesisFromFirestore(
  raw: Record<string, unknown>,
): (SyncedStockThesisInput & { tags: string[]; updatedAt: string }) | null {
  const ticker = typeof raw.ticker === 'string' ? raw.ticker.trim().toUpperCase() : '';
  if (!ticker) return null;
  const conviction =
    typeof raw.conviction === 'string' && ALLOWED_CONVICTIONS.has(raw.conviction)
      ? (raw.conviction as SyncedStockThesisInput['conviction'])
      : 'None';
  const stance =
    typeof raw.stance === 'string' && ALLOWED_STANCES.has(raw.stance)
      ? (raw.stance as SyncedStockThesisInput['stance'])
      : 'Neutral';

  return {
    ticker,
    conviction,
    stance,
    targetBuyPrice: clampFiniteNumberOrNull(raw.targetBuyPrice, 0, 10000000),
    targetExitPrice: clampFiniteNumberOrNull(raw.targetExitPrice, 0, 10000000),
    thesis: typeof raw.thesis === 'string' ? raw.thesis : '',
    catalysts: typeof raw.catalysts === 'string' ? raw.catalysts : '',
    risks: typeof raw.risks === 'string' ? raw.risks : '',
    tags: normalizeThesisTags(raw.tags),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}
