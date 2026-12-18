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

// ---------------------------------------------------------------------------
// Per-User Research State & Stock Thesis Notes (Cross-Device Sync)
// ---------------------------------------------------------------------------

export interface SyncedPromptPrefs {
  sectorOverride: string;
  includeSimpleMath: boolean;
  includePast4Q: boolean;
  horizonYears: 2 | 3;
  customFocus: string;
}

export interface SyncedUserResearchState {
  customMetrics: Array<{
    id: string;
    key: string;
    label: string;
    shortLabel: string;
    formula: string;
    unit: string;
    description?: string;
    createdAt: string;
  }>;
  savedLayouts: Array<{
    id: string;
    name: string;
    metrics: string[];
    timeframe?: TimeframeRange;
    fairComparison?: boolean;
    multiYAxis?: boolean;
    description?: string;
    updatedAt: string;
  }>;
  collapsedSections: Partial<Record<'charts' | 'comparison' | 'guidance' | 'financials', boolean>>;
  showChartEvents: boolean;
  promptPrefs: SyncedPromptPrefs;
  scenarioOverrides: Record<
    string,
    {
      bearGrowthPct?: number | null;
      baseGrowthPct?: number | null;
      bullGrowthPct?: number | null;
      bearMultiple?: number | null;
      baseMultiple?: number | null;
      bullMultiple?: number | null;
    }
  >;
}

export interface FirestoreUserResearchStateFields extends SyncedUserResearchState {
  ownerId: string;
}

export interface SyncedStockThesisInput {
  ticker: string;
  conviction: 'High' | 'Medium' | 'Low' | 'Watchlist' | 'None';
  stance: 'Bullish' | 'Neutral' | 'Bearish';
  targetBuyPrice: number | null;
  targetExitPrice: number | null;
  thesis: string;
  catalysts: string;
  risks: string;
}

export interface FirestoreUserStockThesisFields extends SyncedStockThesisInput {
  ownerId: string;
  tickerId: string;
}

const ALLOWED_CONVICTIONS = new Set(['High', 'Medium', 'Low', 'Watchlist', 'None']);
const ALLOWED_STANCES = new Set(['Bullish', 'Neutral', 'Bearish']);
const ALLOWED_SECTION_IDS = new Set(['charts', 'comparison', 'guidance', 'financials']);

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

export function buildFirestoreUserResearchPayload(
  ownerId: string,
  state: SyncedUserResearchState,
): FirestoreUserResearchStateFields {
  const cleanOwnerId = sanitizeFirestoreId(ownerId, 'user');

  const customMetrics = (Array.isArray(state.customMetrics) ? state.customMetrics : [])
    .filter((m) => m && typeof m.key === 'string' && m.key.startsWith('custom_') && typeof m.formula === 'string')
    .slice(0, 30)
    .map((m) => ({
      id: sanitizeFirestoreId(String(m.id || m.key), 'cm').slice(0, 80),
      key: m.key.trim().slice(0, 64),
      label: String(m.label || m.shortLabel || m.key).trim().slice(0, 80),
      shortLabel: String(m.shortLabel || m.label || m.key).trim().slice(0, 24),
      formula: m.formula.trim().slice(0, 240),
      unit: String(m.unit || 'ratio').trim().slice(0, 20),
      ...(m.description && String(m.description).trim()
        ? { description: String(m.description).trim().slice(0, 200) }
        : {}),
      createdAt: typeof m.createdAt === 'string' && m.createdAt ? m.createdAt.slice(0, 40) : new Date().toISOString(),
    }));

  const savedLayouts = (Array.isArray(state.savedLayouts) ? state.savedLayouts : [])
    .filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string' && Array.isArray(l.metrics) && l.metrics.length > 0)
    .slice(0, 30)
    .map((l) => ({
      id: sanitizeFirestoreId(l.id, 'layout').slice(0, 80),
      name: l.name.trim().slice(0, 80),
      metrics: l.metrics
        .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        .map((k) => k.trim().slice(0, 64))
        .slice(0, 48),
      ...(l.timeframe && ALLOWED_TIMEFRAMES.has(l.timeframe) ? { timeframe: l.timeframe } : {}),
      ...(typeof l.fairComparison === 'boolean' ? { fairComparison: l.fairComparison } : {}),
      ...(typeof l.multiYAxis === 'boolean' ? { multiYAxis: l.multiYAxis } : {}),
      ...(l.description && String(l.description).trim()
        ? { description: String(l.description).trim().slice(0, 200) }
        : {}),
      updatedAt: typeof l.updatedAt === 'string' && l.updatedAt ? l.updatedAt.slice(0, 40) : new Date().toISOString(),
    }));

  const collapsedSections: SyncedUserResearchState['collapsedSections'] = {};
  if (state.collapsedSections && typeof state.collapsedSections === 'object') {
    for (const [k, v] of Object.entries(state.collapsedSections)) {
      if (ALLOWED_SECTION_IDS.has(k) && typeof v === 'boolean') {
        collapsedSections[k as 'charts' | 'comparison' | 'guidance' | 'financials'] = v;
      }
    }
  }

  const rawPrompt = state.promptPrefs ?? {
    sectorOverride: 'auto',
    includeSimpleMath: true,
    includePast4Q: true,
    horizonYears: 2,
    customFocus: '',
  };
  const promptPrefs: SyncedPromptPrefs = {
    sectorOverride: typeof rawPrompt.sectorOverride === 'string' ? rawPrompt.sectorOverride.trim().slice(0, 40) || 'auto' : 'auto',
    includeSimpleMath: rawPrompt.includeSimpleMath !== false,
    includePast4Q: rawPrompt.includePast4Q !== false,
    horizonYears: rawPrompt.horizonYears === 3 ? 3 : 2,
    customFocus: typeof rawPrompt.customFocus === 'string' ? rawPrompt.customFocus.trim().slice(0, 400) : '',
  };

  const scenarioOverrides: SyncedUserResearchState['scenarioOverrides'] = {};
  if (state.scenarioOverrides && typeof state.scenarioOverrides === 'object') {
    let count = 0;
    for (const [key, val] of Object.entries(state.scenarioOverrides)) {
      if (count >= 200) break;
      if (!val || typeof val !== 'object') continue;
      const cleanKey = key.trim().slice(0, 40);
      if (!cleanKey) continue;
      const entry: SyncedUserResearchState['scenarioOverrides'][string] = {};
      const fields = [
        'bearGrowthPct',
        'baseGrowthPct',
        'bullGrowthPct',
        'bearMultiple',
        'baseMultiple',
        'bullMultiple',
      ] as const;
      let hasAny = false;
      for (const f of fields) {
        if (val[f] === null) {
          entry[f] = null;
          hasAny = true;
        } else if (typeof val[f] === 'number' && Number.isFinite(val[f])) {
          entry[f] = f.includes('Multiple')
            ? Math.max(0, Math.min(500, val[f]!))
            : Math.max(-99, Math.min(500, val[f]!));
          hasAny = true;
        }
      }
      if (hasAny) {
        scenarioOverrides[cleanKey] = entry;
        count++;
      }
    }
  }

  return {
    ownerId: cleanOwnerId,
    customMetrics,
    savedLayouts,
    collapsedSections,
    showChartEvents: Boolean(state.showChartEvents),
    promptPrefs,
    scenarioOverrides,
  };
}

export function hydrateUserResearchStateFromFirestore(
  raw: Record<string, unknown>,
): SyncedUserResearchState | null {
  if (!raw || typeof raw !== 'object') return null;
  const payload = buildFirestoreUserResearchPayload(
    typeof raw.ownerId === 'string' ? raw.ownerId : 'user',
    {
      customMetrics: Array.isArray(raw.customMetrics)
        ? (raw.customMetrics as SyncedUserResearchState['customMetrics'])
        : [],
      savedLayouts: Array.isArray(raw.savedLayouts)
        ? (raw.savedLayouts as SyncedUserResearchState['savedLayouts'])
        : [],
      collapsedSections:
        raw.collapsedSections && typeof raw.collapsedSections === 'object'
          ? (raw.collapsedSections as SyncedUserResearchState['collapsedSections'])
          : {},
      showChartEvents: raw.showChartEvents === true,
      promptPrefs:
        raw.promptPrefs && typeof raw.promptPrefs === 'object'
          ? (raw.promptPrefs as SyncedPromptPrefs)
          : {
              sectorOverride: 'auto',
              includeSimpleMath: true,
              includePast4Q: true,
              horizonYears: 2,
              customFocus: '',
            },
      scenarioOverrides:
        raw.scenarioOverrides && typeof raw.scenarioOverrides === 'object'
          ? (raw.scenarioOverrides as SyncedUserResearchState['scenarioOverrides'])
          : {},
    },
  );
  return {
    customMetrics: payload.customMetrics,
    savedLayouts: payload.savedLayouts,
    collapsedSections: payload.collapsedSections,
    showChartEvents: payload.showChartEvents,
    promptPrefs: payload.promptPrefs,
    scenarioOverrides: payload.scenarioOverrides,
  };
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
  };
}

export function hydrateUserStockThesisFromFirestore(
  raw: Record<string, unknown>,
): (SyncedStockThesisInput & { updatedAt: string }) | null {
  const ticker = typeof raw.ticker === 'string' ? raw.ticker.trim().toUpperCase() : '';
  if (!ticker) return null;
  const conviction = typeof raw.conviction === 'string' && ALLOWED_CONVICTIONS.has(raw.conviction)
    ? (raw.conviction as SyncedStockThesisInput['conviction'])
    : 'None';
  const stance = typeof raw.stance === 'string' && ALLOWED_STANCES.has(raw.stance)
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
    updatedAt: timestampToIso(raw.updatedAt),
  };
}

