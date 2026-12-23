export interface RecentStudyRecord {
  id: string;
  tickers: string[];
  label?: string;
  listId?: string | null;
  openedAt: string;
}

export const RECENT_STUDIES_STORAGE_KEY = 'equitypeerpace.recentStudies.v1';
export const MAX_RECENT_STUDIES = 8;

export function normalizeStudyTickers(tickers: string[]): string[] {
  return Array.from(
    new Set(
      tickers
        .map((t) => String(t ?? '').trim().toUpperCase().replace(/\.(NS|BO)$/i, ''))
        .filter((t) => /^[A-Z0-9&._-]{1,20}$/.test(t)),
    ),
  );
}

export function buildRecentStudyKey(tickers: string[]): string {
  return normalizeStudyTickers(tickers).sort().join(',');
}

export function loadRecentStudies(storage?: Pick<Storage, 'getItem'>): RecentStudyRecord[] {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return [];

  try {
    const raw = store.getItem(RECENT_STUDIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const cleaned: RecentStudyRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<RecentStudyRecord>;
      const tickers = Array.isArray(rec.tickers) ? normalizeStudyTickers(rec.tickers) : [];
      if (tickers.length === 0) continue;
      cleaned.push({
        id: typeof rec.id === 'string' && rec.id.trim() ? rec.id : buildRecentStudyKey(tickers),
        tickers,
        ...(typeof rec.label === 'string' && rec.label.trim()
          ? { label: rec.label.trim().slice(0, 80) }
          : {}),
        ...(typeof rec.listId === 'string' || rec.listId === null
          ? { listId: rec.listId }
          : {}),
        openedAt:
          typeof rec.openedAt === 'string' && rec.openedAt.trim()
            ? rec.openedAt
            : new Date().toISOString(),
      });
    }
    return cleaned.slice(0, MAX_RECENT_STUDIES);
  } catch {
    return [];
  }
}

export function saveRecentStudies(
  studies: RecentStudyRecord[],
  storage?: Pick<Storage, 'setItem'>,
): void {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return;

  try {
    store.setItem(
      RECENT_STUDIES_STORAGE_KEY,
      JSON.stringify(studies.slice(0, MAX_RECENT_STUDIES)),
    );
  } catch {
    // Ignore quota or private-mode errors
  }
}

export function recordRecentStudy(
  current: RecentStudyRecord[],
  input: {
    tickers: string[];
    label?: string | null;
    listId?: string | null;
    nowIso?: string;
  },
): RecentStudyRecord[] {
  const tickers = normalizeStudyTickers(input.tickers);
  if (tickers.length === 0) return current;

  const key = buildRecentStudyKey(tickers);
  const existing = current.find((s) => s.id === key);
  const label =
    typeof input.label === 'string' && input.label.trim()
      ? input.label.trim().slice(0, 80)
      : existing?.label;
  const listId =
    input.listId !== undefined ? input.listId : existing?.listId ?? null;

  const nextEntry: RecentStudyRecord = {
    id: key,
    tickers,
    ...(label ? { label } : {}),
    listId,
    openedAt: input.nowIso ?? new Date().toISOString(),
  };

  return [nextEntry, ...current.filter((s) => s.id !== key)].slice(0, MAX_RECENT_STUDIES);
}

export function removeRecentStudy(
  current: RecentStudyRecord[],
  id: string,
): RecentStudyRecord[] {
  return current.filter((s) => s.id !== id);
}

export function clearRecentStudies(storage?: Pick<Storage, 'removeItem'>): void {
  const store =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.removeItem(RECENT_STUDIES_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function formatRelativeStudyTime(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  const diffMonths = Math.floor(diffDays / 30);
  return `${diffMonths}mo ago`;
}
