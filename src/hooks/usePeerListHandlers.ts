import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type {
  AdminAuthStatus,
  CompanyPeerData,
  LocalCacheStatusSummary,
  PeerListVisibility,
  SavedPeerList,
} from '../types/financial.ts';
import type { SaveMarketPeerListPayload } from '../components/ScreenerMarketExplorerModal.tsx';
import { deletePeerListFromLocalDb } from '../utils/localWorkspaceDb.ts';
import { canModifyPeerList, isAdminManagedPeerList } from '../utils/peerListPermissions.ts';

interface AuthUserLike {
  uid: string;
  displayName?: string | null;
  email?: string | null;
}

export interface CreatePeerListInput {
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  visibility?: PeerListVisibility;
}

export interface UsePeerListHandlersParams {
  user: AuthUserLike | null;
  adminStatus: AdminAuthStatus;
  tickers: string[];
  activeListId: string | null;
  effectivePeerLists: SavedPeerList[];
  localOnlyLists: SavedPeerList[];
  localCacheByTickerRef: MutableRefObject<Record<string, CompanyPeerData>>;
  setSavedPeerLists: Dispatch<SetStateAction<SavedPeerList[]>>;
  setActiveListId: Dispatch<SetStateAction<string | null>>;
  setLocalCacheStatus: Dispatch<SetStateAction<LocalCacheStatusSummary>>;
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setValidationError: Dispatch<SetStateAction<string | null>>;
  upsertAdminPeerList: (list: SavedPeerList, noticeMessage?: string) => SavedPeerList;
  upsertLocalOnlyPeerList: (list: SavedPeerList, noticeMessage?: string) => SavedPeerList;
  resolveActiveAdminToken: () => Promise<string | null>;
  refreshAdminStatusFromServer: (token?: string | null) => Promise<void>;
  signInWithGoogle: () => Promise<unknown>;
  createPeerListInCloud: (input: {
    id?: string;
    name: string;
    tickers: string[];
    sectorTag?: string;
    notes?: string;
    sourceIndustryPath?: string;
    sourceIndustryName?: string;
    visibility?: PeerListVisibility;
    pinned?: boolean;
  }) => Promise<unknown>;
  updatePeerListInCloud: (list: SavedPeerList) => Promise<unknown>;
  deletePeerListInCloud: (id: string) => Promise<unknown>;
  clonePublicPeerList: (sourceList: SavedPeerList) => Promise<SavedPeerList>;
  handleOpenStudyList: (options: {
    tickers: string[];
    listId: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
}

export function usePeerListHandlers({
  user,
  adminStatus,
  tickers,
  activeListId,
  effectivePeerLists,
  localOnlyLists,
  localCacheByTickerRef,
  setSavedPeerLists,
  setActiveListId,
  setLocalCacheStatus,
  setPeerImportNotice,
  setValidationError,
  upsertAdminPeerList,
  upsertLocalOnlyPeerList,
  resolveActiveAdminToken,
  refreshAdminStatusFromServer,
  signInWithGoogle,
  createPeerListInCloud,
  updatePeerListInCloud,
  deletePeerListInCloud,
  clonePublicPeerList,
  handleOpenStudyList,
}: UsePeerListHandlersParams) {
  const handleCreatePeerList = (input: CreatePeerListInput): SavedPeerList | null => {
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

    if (adminStatus.authenticated) {
      return upsertAdminPeerList(
        newList,
        `Saved ${visibility} Admin peer list "${newList.name}" (${newList.tickers.length} ${
          newList.tickers.length === 1 ? 'stock' : 'stocks'
        }).`,
      );
    }

    if (user) {
      void createPeerListInCloud({
        id: listId,
        name: newList.name,
        tickers: newList.tickers,
        sectorTag: newList.sectorTag,
        notes: newList.notes,
        sourceIndustryPath: newList.sourceIndustryPath,
        sourceIndustryName: newList.sourceIndustryName,
        visibility,
        pinned: false,
      })
        .then(() => {
          setPeerImportNotice({
            kind: 'success',
            message: `Saved custom ${visibility} peer list "${newList.name}" (${newList.tickers.length} ${
              newList.tickers.length === 1 ? 'stock' : 'stocks'
            }) to your Google account.`,
          });
        })
        .catch(() => {
          setValidationError(
            `Unable to save "${newList.name}" to cloud right now. Please try again.`,
          );
        });
      return newList;
    }

    return upsertLocalOnlyPeerList(
      newList,
      `Saved custom peer list "${newList.name}" (${newList.tickers.length} ${
        newList.tickers.length === 1 ? 'stock' : 'stocks'
      }) locally in this browser.`,
    );
  };

  const handleSaveFromMarketExplorer = (
    payload: SaveMarketPeerListPayload,
  ): SavedPeerList | null => {
    const saved = handleCreatePeerList({
      name: payload.name,
      tickers: payload.tickers,
      sectorTag: payload.sectorTag,
      notes: payload.notes,
      sourceIndustryPath: payload.sourceIndustryPath,
      sourceIndustryName: payload.sourceIndustryName,
      visibility: 'public',
    });
    if (!saved) return null;

    if (payload.openStudyAfterSave) {
      const cachedCount = saved.tickers.filter((t) =>
        Boolean(localCacheByTickerRef.current[t]),
      ).length;
      handleOpenStudyList({
        tickers: saved.tickers,
        listId: saved.id,
        mode: cachedCount === saved.tickers.length ? 'cached-only' : 'fetch-missing',
      });
    }
    return saved;
  };

  const handleSaveCurrentBasketAsList = (
    name: string,
    sectorTag?: string,
    visibility?: PeerListVisibility,
  ): SavedPeerList | null => {
    if (tickers.length === 0) return null;
    const saved = handleCreatePeerList({
      name,
      tickers,
      sectorTag,
      visibility: visibility ?? 'public',
    });
    if (saved) {
      setActiveListId(saved.id);
    }
    return saved;
  };

  const handleUpdatePeerList = (updated: SavedPeerList) => {
    const allowed = canModifyPeerList(updated, {
      isAdminAuthenticated: adminStatus.authenticated,
      currentUserId: user?.uid ?? null,
    });
    if (!allowed) {
      setValidationError(
        `Peer list "${updated.name}" is managed by Admin and cannot be modified. Use "Copy & Edit" to save your own custom peer list.`,
      );
      return;
    }

    if (isAdminManagedPeerList(updated)) {
      upsertAdminPeerList(updated, `Updated Admin peer list "${updated.name}".`);
      return;
    }

    if (user && updated.source === 'firestore') {
      void updatePeerListInCloud(updated)
        .then(() => {
          setPeerImportNotice({
            kind: 'success',
            message: `Updated cloud peer list "${updated.name}" (${updated.visibility === 'private' ? 'Private' : 'Public'}).`,
          });
        })
        .catch(() => {
          setValidationError(`Unable to update "${updated.name}" in cloud.`);
        });
      return;
    }
    upsertLocalOnlyPeerList(updated, `Updated custom peer list "${updated.name}".`);
  };

  const handleDeletePeerList = (id: string) => {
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

    if (isAdminManagedPeerList(target)) {
      setSavedPeerLists((prev) => {
        const next = prev.filter((item) => item.id !== id);
        setLocalCacheStatus((status) => ({
          ...status,
          savedListCount: next.length,
        }));
        return next;
      });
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

    setSavedPeerLists((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setLocalCacheStatus((status) => ({
        ...status,
        savedListCount: next.length,
      }));
      return next;
    });
    void deletePeerListFromLocalDb(id);
    setPeerImportNotice({ kind: 'success', message: `Deleted custom list "${target.name}".` });
  };

  const handleDuplicatePeerList = (id: string) => {
    const original = effectivePeerLists.find((l) => l.id === id);
    if (!original) return;
    handleCreatePeerList({
      name: `${original.name} (Copy)`,
      tickers: original.tickers,
      sectorTag: original.sectorTag,
      notes: original.notes,
      sourceIndustryPath: original.sourceIndustryPath,
      sourceIndustryName: original.sourceIndustryName,
      visibility: adminStatus.authenticated ? (original.visibility ?? 'public') : 'private',
    });
  };

  const handleTogglePinPeerList = (id: string) => {
    const target = effectivePeerLists.find((l) => l.id === id);
    if (!target) return;
    handleUpdatePeerList({
      ...target,
      pinned: !target.pinned,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleClonePublicPeerList = async (sourceList: SavedPeerList): Promise<void> => {
    if (!user) {
      const signedIn = await signInWithGoogle();
      if (!signedIn) return;
    }
    try {
      const cloned = await clonePublicPeerList(sourceList);
      setPeerImportNotice({
        kind: 'success',
        message: `Cloned "${sourceList.name}" into My Peer Lists as "${cloned.name}".`,
      });
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Unable to clone public peer list right now.',
      );
    }
  };

  const handleSyncLocalListsToCloud = async (): Promise<void> => {
    if (!user || localOnlyLists.length === 0) return;
    let syncedCount = 0;
    for (const list of localOnlyLists) {
      try {
        await createPeerListInCloud({
          name: list.name,
          tickers: list.tickers,
          sectorTag: list.sectorTag,
          notes: list.notes,
          sourceIndustryPath: list.sourceIndustryPath,
          sourceIndustryName: list.sourceIndustryName,
          visibility: list.visibility ?? 'public',
          pinned: Boolean(list.pinned),
        });
        syncedCount++;
      } catch {
        // Continue syncing remaining lists
      }
    }
    if (syncedCount > 0) {
      setPeerImportNotice({
        kind: 'success',
        message: `Synced ${syncedCount} local peer ${syncedCount === 1 ? 'list' : 'lists'} to your Google cloud account.`,
      });
    }
  };

  return {
    handleCreatePeerList,
    handleSaveFromMarketExplorer,
    handleSaveCurrentBasketAsList,
    handleUpdatePeerList,
    handleDeletePeerList,
    handleDuplicatePeerList,
    handleTogglePinPeerList,
    handleClonePublicPeerList,
    handleSyncLocalListsToCloud,
  };
}
