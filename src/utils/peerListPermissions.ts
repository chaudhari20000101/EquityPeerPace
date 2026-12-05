import type { PeerListVisibility, SavedPeerList } from '../types/financial.ts';
import { sortSavedPeerLists } from './localWorkspaceDb.ts';

export interface PeerListPermissionContext {
  isAdminAuthenticated: boolean;
  currentUserId: string | null;
}

export interface CopyCustomPeerListDraft {
  sourceListName: string;
  name: string;
  tickers: string[];
  sectorTag: string;
  notes: string;
  visibility: PeerListVisibility;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
}

/**
 * Returns true if the peer list is part of the Admin-managed shared catalog
 * (stored in the shared Turso/SQLite database or authored under the Admin role).
 */
export function isAdminManagedPeerList(list: SavedPeerList): boolean {
  if (list.source === 'admin') return true;
  if (
    !list.source &&
    (list.ownerLabel?.toLowerCase() === 'admin' || list.ownerLabel?.toLowerCase() === 'workspace')
  ) {
    return true;
  }
  return false;
}

/**
 * Determines whether the current viewer is permitted to modify, pin, change visibility,
 * or delete a saved peer list.
 *
 * - Admin-managed lists (`source === 'admin'`): ONLY editable when `isAdminAuthenticated` is true.
 *   Neither guests nor other Google accounts may modify or delete them.
 * - Firestore user lists (`source === 'firestore'`): editable by the list's owning Google UID or Admin.
 * - Browser-local custom lists (`source === 'local'`): editable locally in the current browser.
 */
export function canModifyPeerList(
  list: SavedPeerList,
  ctx: PeerListPermissionContext,
): boolean {
  if (isAdminManagedPeerList(list)) {
    return ctx.isAdminAuthenticated;
  }
  if (list.source === 'firestore') {
    if (ctx.isAdminAuthenticated) return true;
    return Boolean(ctx.currentUserId && list.ownerId && list.ownerId === ctx.currentUserId);
  }
  return true;
}

/**
 * Prepares an editable custom peer list draft copied from any read-only Admin or community list
 * so guests and other Google users can customize tickers, name, notes, and visibility freely.
 */
export function buildCopyCustomListDraft(list: SavedPeerList): CopyCustomPeerListDraft {
  const baseName = list.name.replace(/\s*\((?:Custom|Copy)\)\s*$/i, '').trim() || list.name;
  return {
    sourceListName: list.name,
    name: `${baseName} (Custom)`.slice(0, 140),
    tickers: Array.from(new Set(list.tickers)),
    sectorTag: (list.sectorTag || list.sourceIndustryName || '').slice(0, 100),
    notes: (list.notes || '').slice(0, 400),
    visibility: 'private',
    ...(list.sourceIndustryPath ? { sourceIndustryPath: list.sourceIndustryPath } : {}),
    ...(list.sourceIndustryName ? { sourceIndustryName: list.sourceIndustryName } : {}),
  };
}

/**
 * Combines Admin-managed catalog lists with the current user's personal custom lists
 * (Firestore cloud lists when signed in, or browser-local custom lists when in Guest mode),
 * guaranteeing Admin lists keep `source: 'admin'` and never collide with user copies.
 */
export function mergeEffectivePeerLists(params: {
  isSignedIn: boolean;
  cloudPeerLists: SavedPeerList[];
  workspacePeerLists: SavedPeerList[];
}): SavedPeerList[] {
  const byId = new Map<string, SavedPeerList>();

  // First include Admin-managed lists from the shared database
  for (const list of params.workspacePeerLists) {
    if (isAdminManagedPeerList(list)) {
      byId.set(list.id, {
        ...list,
        source: 'admin',
        visibility: list.visibility ?? 'public',
      });
    }
  }

  if (params.isSignedIn) {
    // Signed-in users see their own Firestore custom lists alongside the Admin catalog
    for (const cloudList of params.cloudPeerLists) {
      byId.set(cloudList.id, {
        ...cloudList,
        source: 'firestore',
        visibility: cloudList.visibility ?? 'public',
      });
    }
  } else {
    // Guests see their browser-local custom lists alongside the Admin catalog
    for (const localList of params.workspacePeerLists) {
      if (!isAdminManagedPeerList(localList) && !byId.has(localList.id)) {
        byId.set(localList.id, {
          ...localList,
          source: 'local',
          visibility: localList.visibility ?? 'public',
        });
      }
    }
  }

  return sortSavedPeerLists(Array.from(byId.values()));
}
