import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import type { AdminAuthStatus } from '../types/financial.ts';

interface UseAdminAccessFormParams {
  adminStatus: AdminAuthStatus;
  signInWithGoogle: () => Promise<User | null>;
  onAuthenticated: (token: string, nextStatus: AdminAuthStatus) => void;
}

export function useAdminAccessForm({
  adminStatus,
  signInWithGoogle,
  onAuthenticated,
}: UseAdminAccessFormParams) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBootstrap = adminStatus.mode === 'needs_bootstrap' && !adminStatus.authenticated;

  const handleGoogleAdminSignIn = async () => {
    setError(null);
    const signedInUser = await signInWithGoogle();
    if (!signedInUser) return;
    try {
      const idToken = await signedInUser.getIdToken(true);
      const res = await fetch('/api/admin/status', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (res.ok) {
        const nextStatus = (await res.json()) as AdminAuthStatus;
        if (nextStatus.authenticated) {
          onAuthenticated(idToken, nextStatus);
          return;
        }
      }
      setError(
        `Signed in as ${signedInUser.email || 'Google user'}, which is a standard member account. Only the workspace owner Google account or Admin password can trigger upstream refetches.`,
      );
    } catch {
      setError('Signed in, but could not verify Admin privileges with the server.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isBootstrap) {
      if (passcode.trim().length < 6) {
        setError('Admin password must be at least 6 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!passcode.trim()) {
      setError('Enter the admin password.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isBootstrap ? '/api/admin/bootstrap' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const payload = (await res.json()) as {
        token?: string;
        adminStatus?: AdminAuthStatus;
        error?: string;
      };
      if (!res.ok || !payload.token) {
        throw new Error(payload.error || `Authentication failed (HTTP ${res.status}).`);
      }

      const nextStatus: AdminAuthStatus = payload.adminStatus ?? {
        ...adminStatus,
        authenticated: true,
        authMethod: 'passcode',
        mode: isBootstrap ? 'claimed' : adminStatus.mode,
      };
      setPasscode('');
      setConfirmPasscode('');
      onAuthenticated(payload.token, nextStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify admin access.');
    } finally {
      setSubmitting(false);
    }
  };

  return {
    passcode,
    setPasscode,
    confirmPasscode,
    setConfirmPasscode,
    submitting,
    error,
    isBootstrap,
    handleGoogleAdminSignIn,
    handleSubmit,
  };
}
