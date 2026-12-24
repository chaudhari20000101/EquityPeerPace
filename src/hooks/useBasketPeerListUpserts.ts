import type { Dispatch, SetStateAction } from 'react';
import type { LocalCacheStatusSummary, SavedPeerList } from '../types/financial.ts';
import {
  savePeerListToLocalDb,
  sortSavedPeerLists,
} from '../utils/localWorkspaceDb.ts';

interface UseBasketPeerListUpsertsParams {
  setSavedPeerLists: Dispatch<SetStateAction<SavedPeerList[]>>;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  resolveActiveAdminToken: () => Promise<string | null>;
  refreshAdminStatusFromServer: (tokenOverride?: string | null) => Promise<void>;
}

export function useBasketPeerListUpserts({
  setSavedPeerLists,
  setLocalCacheStatus,
  setPeerImportNotice,
  setValidationError,
  resolveActiveAdminToken,
  refreshAdminStatusFromServer,
}: UseBasketPeerListUpsertsParams) {
  const applyPeerListUpdate = (normalized: SavedPeerList) => {
    setSavedPeerLists((prev) => {
      const next = sortSavedPeerLists([
        ...prev.filter((item) => item.id !== normalized.id),
        normalized,
      ]);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
        lastSavedAt: normalized.updatedAt,
      }));
      return next;
    });
  };

  const upsertLocalOnlyPeerList = (list: SavedPeerList, noticeMessage?: string): SavedPeerList => {
    const normalized: SavedPeerList = {
      ...list,
      visibility: list.visibility ?? 'public',
      source: 'local',
    };
    applyPeerListUpdate(normalized);
    void savePeerListToLocalDb(normalized);
    if (noticeMessage) {
      setPeerImportNotice({ kind: 'success', message: noticeMessage });
    }
    return normalized;
  };

  const upsertAdminPeerList = (list: SavedPeerList, noticeMessage?: string): SavedPeerList => {
    const normalized: SavedPeerList = {
      ...list,
      visibility: list.visibility ?? 'public',
      ownerLabel: list.ownerLabel || 'Admin',
      source: 'admin',
    };
    applyPeerListUpdate(normalized);

    void resolveActiveAdminToken().then(async (token) => {
      if (!token) {
        setValidationError('Admin sign-in is required to save changes to Admin peer lists.');
        return;
      }
      try {
        const res = await fetch('/api/peer-lists', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(normalized),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setValidationError(
            data.error || 'Admin authorization is required to modify shared Admin peer lists.',
          );
          return;
        }
        await refreshAdminStatusFromServer(token);
      } catch {
        setValidationError('Unable to reach server to save Admin peer list.');
      }
    });

    if (noticeMessage) {
      setPeerImportNotice({ kind: 'success', message: noticeMessage });
    }
    return normalized;
  };

  return {
    upsertLocalOnlyPeerList,
    upsertAdminPeerList,
  };
}
