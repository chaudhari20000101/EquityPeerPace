import type { Dispatch, SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  LocalCacheStatusSummary,
  PeerListVisibility,
  SavedPeerList,
} from '../types/financial.ts';
import { deletePeerListFromLocalDb } from '../utils/localWorkspaceDb.ts';
import { canModifyPeerList, isAdminManagedPeerList } from '../utils/peerListPermissions.ts';
import type { CreatePeerListInput } from './usePeerListHandlers.ts';

interface AuthUserLike {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}

export function buildNewPeerList(
  input: CreatePeerListInput,
  user: AuthUserLike | null,
  adminStatus: AdminAuthStatus,
): { newList: SavedPeerList; listId: string; visibility: PeerListVisibility } | null {
  const cleanTickers = Array.from(new Set(input.tickers));
  const cleanName = input.name.trim().slice(0, 140);
  if (!cleanName || cleanTickers.length === 0) return null;

  const now = new Date().toISOString();
  const visibility: PeerListVisibility = input.visibility === 'private' ? 'private' : 'public';
  const listId = `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const newList: SavedPeerList = {
    id: listId,
    name: cleanName,
    tickers: cleanTickers,
    ...(input.sectorTag?.trim() ? { sectorTag: input.sectorTag.trim().slice(0, 100) } : {}),
    ...(input.notes?.trim() ? { notes: input.notes.trim().slice(0, 400) } : {}),
    ...(input.sourceIndustryPath
      ? { sourceIndustryPath: input.sourceIndustryPath.slice(0, 160) }
      : {}),
    ...(input.sourceIndustryName
      ? { sourceIndustryName: input.sourceIndustryName.slice(0, 100) }
      : {}),
    visibility,
    pinned: false,
    cloneCount: 0,
    ...(adminStatus.authenticated
      ? {
          ownerId: user?.uid ?? 'admin',
          ownerLabel: 'Admin',
          source: 'admin' as const,
        }
      : user
        ? {
            ownerId: user.uid,
            ownerName: user.displayName || user.email?.split('@')[0] || 'Investor',
            source: 'firestore' as const,
          }
        : { source: 'local' as const }),
    createdAt: now,
    updatedAt: now,
  };

  return { newList, listId, visibility };
}

export function executeDeletePeerList(params: {
  id: string;
  user: AuthUserLike | null;
  adminStatus: AdminAuthStatus;
  activeListId: string | null;
  effectivePeerLists: SavedPeerList[];
  setSavedPeerLists: Dispatch<SetStateAction<SavedPeerList[]>>;
  setActiveListId: Dispatch<SetStateAction<string | null>>;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  resolveActiveAdminToken: () => Promise<string | null>;
  refreshAdminStatusFromServer: (token?: string | null) => Promise<void>;
  deletePeerListInCloud: (id: string) => Promise<unknown>;
}): void {
  const {
    id,
    user,
    adminStatus,
    activeListId,
    effectivePeerLists,
    setSavedPeerLists,
    setActiveListId,
    setLocalCacheStatus,
    setPeerImportNotice,
    setValidationError,
    resolveActiveAdminToken,
    refreshAdminStatusFromServer,
    deletePeerListInCloud,
  } = params;

  const target = effectivePeerLists.find((l) => l.id === id);
  if (!target) return;

  const allowed = canModifyPeerList(target, {
    isAdminAuthenticated: adminStatus.authenticated,
    currentUserId: user?.uid ?? null,
  });
  if (!allowed) {
    setValidationError(
      `Peer list "${target.name}" is managed by Admin and cannot be deleted.`,
    );
    return;
  }

  if (activeListId === id) {
    setActiveListId(null);
  }

  if (user && target.source === 'firestore') {
    void deletePeerListInCloud(id)
      .then(() => {
        setPeerImportNotice({
          kind: 'success',
          message: `Deleted cloud peer list "${target.name}".`,
        });
      })
      .catch(() => {
        setValidationError(`Unable to delete "${target.name}" from cloud.`);
      });
    return;
  }

  const removeFromLocalState = () => {
    setSavedPeerLists((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
      }));
      return next;
    });
  };

  if (isAdminManagedPeerList(target)) {
    removeFromLocalState();
    void resolveActiveAdminToken().then(async (token) => {
      if (!token) {
        setValidationError('Admin sign-in is required to delete Admin peer lists.');
        return;
      }
      try {
        const res = await fetch(`/api/peer-lists/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setValidationError(data.error || 'Unable to delete Admin peer list.');
          return;
        }
        await refreshAdminStatusFromServer(token);
      } catch {
        setValidationError('Unable to reach server to delete Admin peer list.');
      }
    });
    setPeerImportNotice({ kind: 'success', message: `Deleted Admin list "${target.name}".` });
    return;
  }

  removeFromLocalState();
  void deletePeerListFromLocalDb(id);
  setPeerImportNotice({ kind: 'success', message: `Deleted custom list "${target.name}".` });
}
