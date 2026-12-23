import type {
  ChartPaneConfig,
  MetricKey,
  PeerListVisibility,
  SavedPeerList,
  TimeframeRange,
  UserChartSettings,
} from '../types/financial.ts';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'chaudhari20000101@gmail.com';

const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_TIMEFRAMES = new Set<TimeframeRange>(['1y', '3y', '5y']);

export const PEER_LIST_UPDATE_ALLOWED_KEYS = [
  'name',
  'tickers',
  'sectorTag',
  'notes',
  'sourceIndustryPath',
  'sourceIndustryName',
  'visibility',
  'pinned',
  'ownerName',
  'updatedAt',
] as const;

export interface FirestoreUserProfileFields {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
}

export interface FirestoreChartSettingsFields {
  ownerId: string;
  timeframe: TimeframeRange;
  fairComparison: boolean;
  multiYAxis: boolean;
  reportingLagEnabled: boolean;
  showGuidanceOverlay: boolean;
  paneMetrics: string[];
}

export interface FirestorePeerListCreateFields {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  visibility: PeerListVisibility;
  pinned: boolean;
  cloneCount: number;
}

export interface FirestorePeerListUpdateFields {
  name: string;
  tickers: string[];
  sectorTag: string;
  notes: string;
  sourceIndustryPath: string;
  sourceIndustryName: string;
  visibility: PeerListVisibility;
  pinned: boolean;
  ownerName: string;
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'list'): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
  if (cleaned.length >= 1 && VALID_ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  const generated = `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return generated.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function isValidFirestoreId(id: string): boolean {
  return VALID_ID_PATTERN.test(id);
}

export function sanitizeDisplayName(raw: string | null | undefined, fallback = 'Investor'): string {
  const trimmed = (raw ?? '').trim().slice(0, 80);
  return trimmed.length >= 1 ? trimmed : fallback;
}

export function sanitizePeerListTickers(rawTickers: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of rawTickers) {
    if (typeof item !== 'string') continue;
    const normalized = item
      .trim()
      .toUpperCase()
      .replace(/\.(NS|BO)$/i, '')
      .slice(0, 24);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    clean.push(normalized);
  }
  return clean;
}

export function buildFirestoreUserProfilePayload(input: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
}): FirestoreUserProfileFields {
  const uid = sanitizeFirestoreId(input.uid, 'user');
  const email = (input.email ?? '').trim().slice(0, 160);
  if (email.length < 3 || !email.includes('@')) {
    throw new Error('A verified email address is required to save user profile.');
  }
  const displayName = sanitizeDisplayName(input.displayName || email.split('@')[0], 'Investor');
  const photo = (input.photoURL ?? '').trim().slice(0, 500);

  return {
    uid,
    displayName,
    email,
    ...(photo ? { photoURL: photo } : {}),
  };
}

export function buildFirestoreChartSettingsPayload(
  ownerId: string,
  settings: UserChartSettings,
): FirestoreChartSettingsFields {
  const cleanOwnerId = sanitizeFirestoreId(ownerId, 'user');
  const timeframe: TimeframeRange = ALLOWED_TIMEFRAMES.has(settings.timeframe)
    ? settings.timeframe
    : '3y';
  const paneMetrics = (settings.panes ?? [])
    .map((p) => (typeof p?.metric === 'string' ? p.metric.trim().slice(0, 40) : ''))
    .filter((m) => m.length >= 1)
    .slice(0, 48);

  if (paneMetrics.length === 0) {
    paneMetrics.push('stock_price', 'q_sales');
  }

  return {
    ownerId: cleanOwnerId,
    timeframe,
    fairComparison: Boolean(settings.fairComparison),
    multiYAxis: Boolean(settings.multiYAxis),
    reportingLagEnabled: settings.reportingLagEnabled !== false,
    showGuidanceOverlay: settings.showGuidanceOverlay !== false,
    paneMetrics,
  };
}

export function hydrateChartSettingsFromFirestore(
  raw: Record<string, unknown>,
): UserChartSettings | null {
  const rawMetrics = Array.isArray(raw.paneMetrics)
    ? raw.paneMetrics.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
    : [];
  if (rawMetrics.length === 0) return null;

  const panes: ChartPaneConfig[] = rawMetrics.slice(0, 48).map((metric, idx) => ({
    id: `pane-${idx}-${metric}`,
    metric: metric as MetricKey,
  }));

  const tf = raw.timeframe;
  const timeframe: TimeframeRange = tf === '1y' || tf === '3y' || tf === '5y' ? tf : '3y';

  return {
    panes,
    timeframe,
    fairComparison: Boolean(raw.fairComparison),
    multiYAxis: Boolean(raw.multiYAxis),
    reportingLagEnabled: raw.reportingLagEnabled !== false,
    showGuidanceOverlay: raw.showGuidanceOverlay !== false,
  };
}

export function buildFirestorePeerListCreatePayload(input: {
  id?: string;
  ownerId: string;
  ownerName?: string | null;
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  visibility?: PeerListVisibility;
  pinned?: boolean;
}): FirestorePeerListCreateFields {
  const id = sanitizeFirestoreId(input.id || `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const ownerId = sanitizeFirestoreId(input.ownerId, 'user');
  const ownerName = sanitizeDisplayName(input.ownerName, 'Investor');
  const name = input.name.trim().slice(0, 140);
  if (!name) {
    throw new Error('Peer list name is required.');
  }
  const tickers = sanitizePeerListTickers(input.tickers);
  if (tickers.length < 1) {
    throw new Error('Peer list must contain at least 1 valid ticker.');
  }

  const sectorTag = (input.sectorTag ?? '').trim().slice(0, 100);
  const notes = (input.notes ?? '').trim().slice(0, 400);
  const sourceIndustryPath = (input.sourceIndustryPath ?? '').trim().slice(0, 160);
  const sourceIndustryName = (input.sourceIndustryName ?? '').trim().slice(0, 100);
  const visibility: PeerListVisibility = input.visibility === 'private' ? 'private' : 'public';

  return {
    id,
    ownerId,
    ownerName,
    name,
    tickers,
    ...(sectorTag ? { sectorTag } : {}),
    ...(notes ? { notes } : {}),
    ...(sourceIndustryPath ? { sourceIndustryPath } : {}),
    ...(sourceIndustryName ? { sourceIndustryName } : {}),
    visibility,
    pinned: Boolean(input.pinned),
    cloneCount: 0,
  };
}

export function buildFirestorePeerListUpdatePayload(input: {
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  visibility?: PeerListVisibility;
  pinned?: boolean;
  ownerName?: string | null;
}): FirestorePeerListUpdateFields {
  const name = input.name.trim().slice(0, 140);
  if (!name) {
    throw new Error('Peer list name is required.');
  }
  const tickers = sanitizePeerListTickers(input.tickers);
  if (tickers.length < 1) {
    throw new Error('Peer list must contain at least 1 valid ticker.');
  }

  return {
    name,
    tickers,
    sectorTag: (input.sectorTag ?? '').trim().slice(0, 100),
    notes: (input.notes ?? '').trim().slice(0, 400),
    sourceIndustryPath: (input.sourceIndustryPath ?? '').trim().slice(0, 160),
    sourceIndustryName: (input.sourceIndustryName ?? '').trim().slice(0, 100),
    visibility: input.visibility === 'private' ? 'private' : 'public',
    pinned: Boolean(input.pinned),
    ownerName: sanitizeDisplayName(input.ownerName, 'Investor'),
  };
}

export function timestampToIso(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value;
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    const dt = (value as { toDate: () => Date }).toDate();
    if (dt instanceof Date && Number.isFinite(dt.getTime())) {
      return dt.toISOString();
    }
  }
  return new Date().toISOString();
}

export function hydratePeerListFromFirestore(
  docId: string,
  raw: Record<string, unknown>,
): SavedPeerList | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const tickers = Array.isArray(raw.tickers)
    ? sanitizePeerListTickers(raw.tickers.filter((t): t is string => typeof t === 'string'))
    : [];
  if (!name || tickers.length === 0) return null;

  const visibility: PeerListVisibility = raw.visibility === 'private' ? 'private' : 'public';
  const sectorTag = typeof raw.sectorTag === 'string' && raw.sectorTag.trim() ? raw.sectorTag.trim() : undefined;
  const notes = typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : undefined;
  const sourceIndustryPath =
    typeof raw.sourceIndustryPath === 'string' && raw.sourceIndustryPath.trim()
      ? raw.sourceIndustryPath.trim()
      : undefined;
  const sourceIndustryName =
    typeof raw.sourceIndustryName === 'string' && raw.sourceIndustryName.trim()
      ? raw.sourceIndustryName.trim()
      : undefined;
  const ownerId = typeof raw.ownerId === 'string' ? raw.ownerId : undefined;
  const ownerName = typeof raw.ownerName === 'string' && raw.ownerName.trim() ? raw.ownerName.trim() : undefined;
  const cloneCount =
    typeof raw.cloneCount === 'number' && Number.isFinite(raw.cloneCount) && raw.cloneCount >= 0
      ? Math.floor(raw.cloneCount)
      : 0;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : docId,
    name,
    tickers,
    ...(sectorTag ? { sectorTag } : {}),
    ...(notes ? { notes } : {}),
    ...(sourceIndustryPath ? { sourceIndustryPath } : {}),
    ...(sourceIndustryName ? { sourceIndustryName } : {}),
    visibility,
    ownerId,
    ownerName,
    ownerLabel: ownerName,
    cloneCount,
    source: 'firestore',
    pinned: Boolean(raw.pinned),
    createdAt: timestampToIso(raw.createdAt),
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

export {
  type SyncedPromptPrefs,
  type SyncedUserResearchState,
  type FirestoreUserResearchStateFields,
  type SyncedStockThesisInput,
  type FirestoreUserStockThesisFields,
  sanitizeTickerDocId,
  buildFirestoreUserResearchPayload,
  hydrateUserResearchStateFromFirestore,
  buildFirestoreUserStockThesisPayload,
  hydrateUserStockThesisFromFirestore,
} from './firebaseResearchPayloads.ts';
