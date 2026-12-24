import type { User } from 'firebase/auth';
import type {
  SyncedStockThesisInput,
  SyncedUserResearchState,
} from '../../lib/firebase.ts';
import type {
  PeerListVisibility,
  SavedPeerList,
  UserChartSettings,
} from '../../types/financial.ts';

export interface CreateCloudPeerListInput {
  id?: string;
  name: string;
  tickers: string[];
  sectorTag?: string;
  notes?: string;
  sourceIndustryPath?: string;
  sourceIndustryName?: string;
  visibility?: PeerListVisibility;
  pinned?: boolean;
}

export type ResearchSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export type HydratedCloudThesis = SyncedStockThesisInput & { updatedAt: string };

export interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  isFirebaseAdmin: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  getFreshIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  myPeerLists: SavedPeerList[];
  publicPeerLists: SavedPeerList[];
  cloudListsLoaded: boolean;
  publicGalleryLoaded: boolean;
  cloudChartSettings: UserChartSettings | null;
  cloudResearchState: SyncedUserResearchState | null;
  cloudResearchLoaded: boolean;
  cloudThesisNotes: Record<string, HydratedCloudThesis>;
  cloudThesesLoaded: boolean;
  researchSyncStatus: ResearchSyncStatus;
  createPeerListInCloud: (input: CreateCloudPeerListInput) => Promise<SavedPeerList>;
  updatePeerListInCloud: (list: SavedPeerList) => Promise<void>;
  deletePeerListInCloud: (listId: string) => Promise<void>;
  clonePublicPeerList: (sourceList: SavedPeerList) => Promise<SavedPeerList>;
  saveUserChartSettingsInCloud: (settings: UserChartSettings) => Promise<void>;
  patchUserResearchStateInCloud: (patch: Partial<SyncedUserResearchState>) => Promise<void>;
  saveUserThesisInCloud: (note: SyncedStockThesisInput) => Promise<void>;
  deleteUserThesisInCloud: (ticker: string) => Promise<void>;
}

export const DEFAULT_RESEARCH_STATE: SyncedUserResearchState = {
  customMetrics: [],
  savedLayouts: [],
  collapsedSections: {},
  showChartEvents: true,
  promptPrefs: {
    sectorOverride: 'auto',
    includeSimpleMath: true,
    includePast4Q: true,
    horizonYears: 2,
    customFocus: '',
  },
  scenarioOverrides: {},
  radarWeights: {
    valuation: 25,
    capital_return: 25,
    margin_trend: 25,
    guidance: 25,
  },
};

export function formatAuthPopupError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in window was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this page and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This host domain is not authorized for Google sign-in yet.';
  }
  return err instanceof Error ? err.message : 'Unable to sign in with Google right now.';
}
