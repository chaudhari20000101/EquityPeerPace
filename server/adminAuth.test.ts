import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import { AdminAuthService } from './adminAuth.ts';
import type { WorkspaceRepository } from './db/repository.ts';

function createMockRepo(): WorkspaceRepository {
  const store = new Map<string, string>();
  return {
    getConfigValue: async (key: string) => store.get(key) ?? null,
    insertConfigIfAbsent: async (key: string, value: string) => {
      if (store.has(key)) return false;
      store.set(key, value);
      return true;
    },
  } as unknown as WorkspaceRepository;
}

function makeReq(authHeader?: string): Request {
  return {
    headers: authHeader ? { authorization: authHeader } : {},
  } as unknown as Request;
}

test('AdminAuthService accepts verified Firebase owner ID token and rejects unverified or non-owner tokens', async () => {
  const repo = createMockRepo();
  const service = new AdminAuthService(repo, {
    sessionSecret: 'test-secret',
    envPasscodeProvider: () => '',
    adminEmailProvider: () => 'owner@example.com',
    firebaseTokenVerifier: async (token: string) => {
      if (token === 'hdr.valid_owner.sig') {
        return { uid: 'u1', email: 'OWNER@example.com', emailVerified: true };
      }
      if (token === 'hdr.unverified_owner.sig') {
        return { uid: 'u1', email: 'owner@example.com', emailVerified: false };
      }
      if (token === 'hdr.other_user.sig') {
        return { uid: 'u2', email: 'other@example.com', emailVerified: true };
      }
      return null;
    },
  });

  // Verified owner Google token succeeds
  const okRes = await service.verifyRequestAdmin(makeReq('Bearer hdr.valid_owner.sig'));
  assert.equal(okRes.authenticated, true);
  assert.equal(okRes.method, 'firebase_google');
  assert.equal(okRes.email, 'owner@example.com');

  // Unverified email is rejected
  const unverifiedRes = await service.verifyRequestAdmin(makeReq('Bearer hdr.unverified_owner.sig'));
  assert.equal(unverifiedRes.authenticated, false);
  assert.equal(unverifiedRes.method, 'none');

  // Non-admin user is rejected
  const otherRes = await service.verifyRequestAdmin(makeReq('Bearer hdr.other_user.sig'));
  assert.equal(otherRes.authenticated, false);
  assert.equal(otherRes.method, 'none');

  // Missing header is rejected
  const anonRes = await service.verifyRequestAdmin(makeReq());
  assert.equal(anonRes.authenticated, false);

  // Passcode session token still works seamlessly alongside Firebase Auth
  const boot = await service.bootstrapAdmin('StrongPass123');
  assert.equal(boot.ok, true);
  assert.ok(boot.token);
  const passcodeRes = await service.verifyRequestAdmin(makeReq(`Bearer ${boot.token}`));
  assert.equal(passcodeRes.authenticated, true);
  assert.equal(passcodeRes.method, 'passcode');
});

test('AdminAuthService.verifyAuthenticatedUser rejects guests and accepts any verified user or admin session', async () => {
  const repo = createMockRepo();
  const service = new AdminAuthService(repo, {
    sessionSecret: 'test-secret',
    envPasscodeProvider: () => '',
    adminEmailProvider: () => 'owner@example.com',
    firebaseTokenVerifier: async (token: string) => {
      if (token === 'hdr.member_user.sig') {
        return {
          uid: 'member-uid-1',
          email: 'investor@example.com',
          emailVerified: true,
          name: 'Aarav Investor',
        };
      }
      return null;
    },
  });

  // Guest visitor (no Authorization header) is rejected
  const guest = await service.verifyAuthenticatedUser(makeReq());
  assert.equal(guest, null);

  // Invalid / forged bearer token is rejected
  const invalid = await service.verifyAuthenticatedUser(makeReq('Bearer bad.token.here'));
  assert.equal(invalid, null);

  // Regular signed-in Google user is accepted for feedback / fetch requests
  const member = await service.verifyAuthenticatedUser(makeReq('Bearer hdr.member_user.sig'));
  assert.ok(member);
  assert.equal(member.kind, 'firebase');
  assert.equal(member.uid, 'member-uid-1');
  assert.equal(member.email, 'investor@example.com');
  assert.equal(member.name, 'Aarav Investor');

  // Admin passcode session is also accepted
  const boot = await service.bootstrapAdmin('AdminPass999');
  assert.equal(boot.ok, true);
  const admin = await service.verifyAuthenticatedUser(makeReq(`Bearer ${boot.token}`));
  assert.ok(admin);
  assert.equal(admin.kind, 'admin');
  assert.equal(admin.uid, 'admin_session');
});
