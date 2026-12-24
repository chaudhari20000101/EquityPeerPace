import type { Dispatch, SetStateAction } from 'react';
import type { PeerListVisibility, SavedPeerList } from '../types/financial.ts';

interface CloudSyncListParams {
  user: { uid: string } | null;
  localOnlyLists: SavedPeerList[];
  signInWithGoogle: () => Promise<unknown>;
  clonePublicPeerList: (sourceList: SavedPeerList) => Promise<SavedPeerList>;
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
  setPeerImportNotice: Dispatch<
    SetStateAction<{ kind: 'success' | 'warning'; message: string } | null>
  >;
  setValidationError: Dispatch<SetStateAction<string | null>>;
}

export async function executeClonePublicPeerList(
  sourceList: SavedPeerList,
  params: Pick<
    CloudSyncListParams,
    'user' | 'signInWithGoogle' | 'clonePublicPeerList' | 'setPeerImportNotice' | 'setValidationError'
  >,
): Promise<void> {
  const { user, signInWithGoogle, clonePublicPeerList, setPeerImportNotice, setValidationError } =
    params;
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
}

export async function executeSyncLocalListsToCloud(
  params: Pick<
    CloudSyncListParams,
    'user' | 'localOnlyLists' | 'createPeerListInCloud' | 'setPeerImportNotice'
  >,
): Promise<void> {
  const { user, localOnlyLists, createPeerListInCloud, setPeerImportNotice } = params;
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
}
