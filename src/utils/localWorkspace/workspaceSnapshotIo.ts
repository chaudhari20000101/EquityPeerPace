import type {
  CompanyPeerData,
  EquityPeerPaceWorkspaceSnapshot,
  ManagementGuidance,
  SavedPeerList,
} from '../../types/financial.ts';
import { parseImportedGuidancePayload } from '../guidance.ts';
import {
  TICKER_PATTERN,
  WORKSPACE_SCHEMA_VERSION,
  isValidPeerData,
  normalizeSavedPeerList,
  sortSavedPeerLists,
} from './idbCore.ts';

/**
 * Serializes the full EquityPeerPace local workspace (cached stocks, saved peer lists, active basket, and guidance)
 * into a portable, human-readable JSON file for backup or sharing across devices.
 */
export function createWorkspaceExportJson(params: {
  activeTickers: string[];
  peersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists?: SavedPeerList[];
}): string {
  const snapshot: EquityPeerPaceWorkspaceSnapshot = {
    app: 'EquityPeerPace',
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    activeTickers: [...params.activeTickers],
    peers: params.peersByTicker,
    guidanceByTicker: params.guidanceByTicker,
    ...(params.savedPeerLists && params.savedPeerLists.length > 0
      ? { savedPeerLists: params.savedPeerLists }
      : {}),
  };
  return JSON.stringify(snapshot, null, 2);
}

/**
 * Parses and strictly validates an imported EquityPeerPace Workspace JSON file.
 * Supports v1 and v2 snapshots (including Saved Peer Lists) as well as legacy PeerPace backups.
 */
export function parseWorkspaceImportJson(rawText: string): {
  activeTickers: string[];
  peersByTicker: Record<string, CompanyPeerData>;
  guidanceByTicker: Record<string, ManagementGuidance>;
  savedPeerLists: SavedPeerList[];
  peerCount: number;
  guidanceCount: number;
  savedListCount: number;
  exportedAt: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file: unable to parse workspace snapshot.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid workspace file: expected an EquityPeerPace JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  const peersByTicker: Record<string, CompanyPeerData> = {};

  const rawPeers = obj.peers;
  if (rawPeers && typeof rawPeers === 'object' && !Array.isArray(rawPeers)) {
    for (const [key, val] of Object.entries(rawPeers as Record<string, unknown>)) {
      if (isValidPeerData(val)) {
        const ticker = (val.ticker || key).toUpperCase().trim();
        peersByTicker[ticker] = { ...val, ticker };
      }
    }
  } else if (Array.isArray(rawPeers)) {
    for (const val of rawPeers) {
      if (isValidPeerData(val)) {
        const ticker = val.ticker.toUpperCase().trim();
        peersByTicker[ticker] = { ...val, ticker };
      }
    }
  }

  let guidanceByTicker: Record<string, ManagementGuidance> = {};
  let guidanceCount = 0;

  if (
    obj.guidanceByTicker &&
    typeof obj.guidanceByTicker === 'object' &&
    !Array.isArray(obj.guidanceByTicker) &&
    Object.keys(obj.guidanceByTicker as Record<string, unknown>).length > 0
  ) {
    try {
      const parsedGuidance = parseImportedGuidancePayload({
        guidanceByTicker: obj.guidanceByTicker,
      });
      guidanceByTicker = parsedGuidance.guidanceByTicker;
      guidanceCount = parsedGuidance.importedCount;
    } catch {
      // Allow workspace with valid peers/lists even if guidance block is empty
    }
  }

  const savedPeerLists: SavedPeerList[] = [];
  if (Array.isArray(obj.savedPeerLists)) {
    const seenIds = new Set<string>();
    for (const item of obj.savedPeerLists) {
      const normalized = normalizeSavedPeerList(item);
      if (normalized && !seenIds.has(normalized.id)) {
        seenIds.add(normalized.id);
        savedPeerLists.push(normalized);
      }
    }
  }

  const peerTickers = Object.keys(peersByTicker);
  if (peerTickers.length === 0 && guidanceCount === 0 && savedPeerLists.length === 0) {
    throw new Error(
      'No valid EquityPeerPace stock datasets, saved peer lists, or guidance records were found in this JSON file.',
    );
  }

  const rawActiveTickers = Array.isArray(obj.activeTickers)
    ? obj.activeTickers
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.toUpperCase().trim())
        .filter((t) => TICKER_PATTERN.test(t))
    : [];

  const uniqueActive = Array.from(
    new Set(rawActiveTickers.length > 0 ? rawActiveTickers : peerTickers),
  );

  return {
    activeTickers: uniqueActive,
    peersByTicker,
    guidanceByTicker,
    savedPeerLists: sortSavedPeerLists(savedPeerLists),
    peerCount: peerTickers.length,
    guidanceCount,
    savedListCount: savedPeerLists.length,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
  };
}

/**
 * Formats an ISO timestamp into a concise, human-readable relative label for quiet metadata text.
 */
export function formatLocalSaveTimestamp(iso: string | null, nowMs = Date.now()): string {
  if (!iso) return 'Not saved yet';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return 'Saved locally';

  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  const d = new Date(parsed);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/**
 * Formats a stock's last fetched timestamp into a compact calendar date (e.g. "28 Nov 2026").
 */
export function formatFetchDateShort(iso: string | null | undefined): string {
  if (!iso) return 'Not fetched';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return 'Cached';
  return new Date(parsed).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
