import type {
  CompanyPeerData,
  PeerFetchProgressState,
  SavedPeerList,
} from '../../types/financial.ts';
import { formatFetchDateShort } from '../../utils/localWorkspaceDb.ts';
import type {
  PeerListViewMode,
  PeerListWithStats,
} from '../../utils/peerListCatalog.ts';

export const VIEW_MODE_STORAGE_KEY = 'equitypeerpace_peer_dir_view_v1';
export const PAGE_SIZE_OPTIONS = [30, 60, 100] as const;
export const DEFAULT_PAGE_SIZE = 30;

export function readStoredViewMode(): PeerListViewMode | null {
  try {
    const val = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (val === 'directory' || val === 'cards') return val;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function formatUpdatedTooltip(entry: PeerListWithStats): string {
  const parts: string[] = [];
  if (entry.latestStockFetchedAt) {
    parts.push(`Latest stock fetch: ${formatFetchDateShort(entry.latestStockFetchedAt)}`);
    if (
      entry.oldestStockFetchedAt &&
      entry.oldestStockFetchedAt !== entry.latestStockFetchedAt
    ) {
      parts.push(`Oldest cached stock: ${formatFetchDateShort(entry.oldestStockFetchedAt)}`);
    }
  }
  if (entry.list.updatedAt) {
    parts.push(`List saved: ${formatFetchDateShort(entry.list.updatedAt)}`);
  }
  return parts.join(' · ');
}

export function computeListFetchProgress(
  listId: string,
  fetchProgress?: PeerFetchProgressState,
): { isThisListFetching: boolean; fetchPct: number; fetchScaleX: number } {
  const isThisListFetching = Boolean(fetchProgress?.active && fetchProgress.listId === listId);
  if (!isThisListFetching || !fetchProgress || fetchProgress.total <= 0) {
    return { isThisListFetching, fetchPct: 0, fetchScaleX: 0.06 };
  }
  const ratio = fetchProgress.completed / fetchProgress.total;
  return {
    isThisListFetching: true,
    fetchPct: Math.max(0, Math.min(100, Math.round(ratio * 100))),
    fetchScaleX: Math.max(0.06, Math.min(1, ratio)),
  };
}

export interface PeerDirectoryItemActionsProps {
  mode: 'my' | 'public';
  items: PeerListWithStats[];
  isAdminAuthenticated: boolean;
  currentUserId: string | null;
  cachedPeersByTicker: Record<string, CompanyPeerData>;
  cloningListId: string | null;
  fetchProgress?: PeerFetchProgressState;
  isAnyFetchActive: boolean;
  confirmDeleteId: string | null;
  onSetConfirmDeleteId: (id: string | null) => void;
  onOpenStudyList: (params: {
    tickers: string[];
    listId?: string | null;
    mode: 'cached-only' | 'fetch-missing';
  }) => void;
  onTriggerFetchList: (list: SavedPeerList) => void;
  onOpenListPrimary: (entry: PeerListWithStats) => void;
  onRefetchPeerList?: (params: {
    tickers: string[];
    listId?: string | null;
    listName?: string | null;
  }) => void;
  onStopFetching?: () => void;
  onUpdatePeerList?: (list: SavedPeerList) => void;
  onEditPeerList?: (list: SavedPeerList) => void;
  onCopyAndCustomizeList?: (list: SavedPeerList) => void;
  onDeletePeerList?: (id: string) => void;
  onDuplicatePeerList?: (id: string) => void;
  onTogglePinPeerList?: (id: string) => void;
  onClonePublicPeerList?: (list: SavedPeerList) => Promise<void>;
}
