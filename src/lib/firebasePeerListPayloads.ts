import type { PeerListVisibility, SavedPeerList } from '../types/financial.ts';
import {
  sanitizeDisplayName,
  sanitizeFirestoreId,
  timestampToIso,
} from './firebasePayloads.ts';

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
  const id = sanitizeFirestoreId(
    input.id || `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  );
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
  const sectorTag =
    typeof raw.sectorTag === 'string' && raw.sectorTag.trim() ? raw.sectorTag.trim() : undefined;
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
  const ownerName =
    typeof raw.ownerName === 'string' && raw.ownerName.trim() ? raw.ownerName.trim() : undefined;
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
