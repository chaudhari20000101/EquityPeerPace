import type {
  ChartPaneConfig,
  MetricKey,
  TimeframeRange,
  UserChartSettings,
} from '../types/financial.ts';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'chaudhari20000101@gmail.com';

const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_TIMEFRAMES = new Set<TimeframeRange>(['1y', '3y', '5y']);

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

export {
  PEER_LIST_UPDATE_ALLOWED_KEYS,
  type FirestorePeerListCreateFields,
  type FirestorePeerListUpdateFields,
  sanitizePeerListTickers,
  buildFirestorePeerListCreatePayload,
  buildFirestorePeerListUpdatePayload,
  hydratePeerListFromFirestore,
} from './firebasePeerListPayloads.ts';

export {
  type SyncedRadarWeights,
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
