import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { AdminAuthStatus } from '../types/financial.ts';

interface AdminModalState {
  open: boolean;
  reason: string | null;
  pendingAction: ((token: string) => void) | null;
}

interface UseWorkspaceAdminSessionParams {
  isFirebaseAdmin: boolean;
  getFreshIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  isAdminModalOpen: boolean;
  setAdminModal: Dispatch<SetStateAction<AdminModalState>>;
}

export function useWorkspaceAdminSession({
  isFirebaseAdmin,
  getFreshIdToken,
  isAdminModalOpen,
  setAdminModal,
}: UseWorkspaceAdminSessionParams) {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const adminTokenRef = useRef<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus>({
    authenticated: false,
    mode: 'claimed',
    driver: 'local_sqlite',
    cachedStockCount: 0,
    savedListCount: 0,
    guidanceCount: 0,
    marketCacheCount: 0,
  });

  const setAdminTokenState = useCallback((nextToken: string | null) => {
    adminTokenRef.current = nextToken;
    setAdminToken(nextToken);
  }, []);

  const resolveActiveAdminToken = useCallback(async (): Promise<string | null> => {
    if (isFirebaseAdmin) {
      const idToken = await getFreshIdToken();
      if (idToken) {
        adminTokenRef.current = idToken;
        setAdminToken(idToken);
        return idToken;
      }
    }
    return adminTokenRef.current;
  }, [isFirebaseAdmin, getFreshIdToken]);

  const requireAdminThen = useCallback(
    (reason: string, action: (token: string) => void) => {
      if (isFirebaseAdmin) {
        void resolveActiveAdminToken().then((freshToken) => {
          if (freshToken) {
            action(freshToken);
          } else {
            setAdminModal({ open: true, reason, pendingAction: action });
          }
        });
        return;
      }
      if (adminTokenRef.current) {
        action(adminTokenRef.current);
        return;
      }
      setAdminModal({
        open: true,
        reason,
        pendingAction: action,
      });
    },
    [isFirebaseAdmin, resolveActiveAdminToken, setAdminModal],
  );

  const refreshAdminStatusFromServer = useCallback(async (tokenOverride?: string | null) => {
    try {
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : adminTokenRef.current;
      const headers: HeadersInit = {};
      if (effectiveToken) headers.Authorization = `Bearer ${effectiveToken}`;
      const res = await fetch('/api/admin/status', { headers });
      if (res.ok) {
        const nextStatus = (await res.json()) as AdminAuthStatus;
        setAdminStatus(nextStatus);
      }
    } catch {
      // Non-fatal background status sync
    }
  }, []);

  useEffect(() => {
    if (!isAdminModalOpen) return;
    void refreshAdminStatusFromServer();
  }, [isAdminModalOpen, refreshAdminStatusFromServer]);

  return {
    adminToken,
    adminTokenRef,
    adminStatus,
    setAdminStatus,
    setAdminTokenState,
    resolveActiveAdminToken,
    requireAdminThen,
    refreshAdminStatusFromServer,
  };
}
