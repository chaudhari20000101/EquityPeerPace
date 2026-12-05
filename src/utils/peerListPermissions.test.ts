import test from 'node:test';
import assert from 'node:assert/strict';
import type { SavedPeerList } from '../types/financial.ts';
import {
  buildCopyCustomListDraft,
  canModifyPeerList,
  isAdminManagedPeerList,
  mergeEffectivePeerLists,
} from './peerListPermissions.ts';

function makeList(overrides: Partial<SavedPeerList>): SavedPeerList {
  return {
    id: 'list-1',
    name: 'Value Retail',
    tickers: ['TRENT', 'V2RETAIL'],
    visibility: 'public',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-02T00:00:00.000Z',
    ...overrides,
  };
}

test('canModifyPeerList blocks Guests and non-admin Google accounts from editing Admin peer lists', () => {
  const adminList = makeList({
    id: 'admin-1',
    source: 'admin',
    ownerLabel: 'Admin',
  });

  assert.equal(isAdminManagedPeerList(adminList), true);
  // Guest cannot modify Admin list
  assert.equal(
    canModifyPeerList(adminList, { isAdminAuthenticated: false, currentUserId: null }),
    false,
  );
  // Another signed-in Google ID cannot modify Admin list
  assert.equal(
    canModifyPeerList(adminList, { isAdminAuthenticated: false, currentUserId: 'other-google-uid' }),
    false,
  );
  // Authenticated Admin CAN modify Admin list
  assert.equal(
    canModifyPeerList(adminList, { isAdminAuthenticated: true, currentUserId: 'admin-uid' }),
    true,
  );
  assert.equal(
    canModifyPeerList(adminList, { isAdminAuthenticated: true, currentUserId: null }),
    true,
  );
});

test('canModifyPeerList enforces Firestore owner-only modification while allowing Admin and local custom copies', () => {
  const adminFirestoreList = makeList({
    id: 'fs-admin-1',
    source: 'firestore',
    ownerId: 'admin-uid',
    ownerName: 'Admin',
  });
  const otherUserFirestoreList = makeList({
    id: 'fs-user-2',
    source: 'firestore',
    ownerId: 'user-2-uid',
    ownerName: 'Investor 2',
  });
  const guestLocalCustomList = makeList({
    id: 'local-custom-1',
    source: 'local',
    name: 'Value Retail (Custom)',
  });

  // Non-admin Google user cannot edit Admin's Firestore list
  assert.equal(
    canModifyPeerList(adminFirestoreList, {
      isAdminAuthenticated: false,
      currentUserId: 'user-2-uid',
    }),
    false,
  );
  // Guest cannot edit any Firestore list
  assert.equal(
    canModifyPeerList(adminFirestoreList, {
      isAdminAuthenticated: false,
      currentUserId: null,
    }),
    false,
  );
  // User 2 CAN edit their own custom Firestore list
  assert.equal(
    canModifyPeerList(otherUserFirestoreList, {
      isAdminAuthenticated: false,
      currentUserId: 'user-2-uid',
    }),
    true,
  );
  // Guest CAN edit their own local custom copy
  assert.equal(
    canModifyPeerList(guestLocalCustomList, {
      isAdminAuthenticated: false,
      currentUserId: null,
    }),
    true,
  );
});

test('buildCopyCustomListDraft creates a clean editable custom copy without stacking suffixes', () => {
  const original = makeList({
    id: 'admin-1',
    name: 'Vehicle, CV & Rural Wheels Finance',
    tickers: ['CHOLAFIN', 'SHRIRAMFIN', 'CHOLAFIN'],
    sectorTag: 'Non Banking Financial Company (NBFC)',
    notes: 'Core NBFC basket',
    source: 'admin',
  });

  const draft = buildCopyCustomListDraft(original);
  assert.equal(draft.sourceListName, 'Vehicle, CV & Rural Wheels Finance');
  assert.equal(draft.name, 'Vehicle, CV & Rural Wheels Finance (Custom)');
  assert.deepEqual(draft.tickers, ['CHOLAFIN', 'SHRIRAMFIN']);
  assert.equal(draft.sectorTag, 'Non Banking Financial Company (NBFC)');
  assert.equal(draft.notes, 'Core NBFC basket');
  assert.equal(draft.visibility, 'private');

  // Copying an already-copied list does not produce "(Custom) (Custom)"
  const copyAgain = buildCopyCustomListDraft(makeList({ name: 'Value Retail (Custom)' }));
  assert.equal(copyAgain.name, 'Value Retail (Custom)');
});

test('mergeEffectivePeerLists preserves Admin catalog alongside signed-in user Firestore lists or guest local copies', () => {
  const adminList = makeList({ id: 'admin-1', name: 'Admin NBFC', source: 'admin' });
  const guestLocal = makeList({ id: 'local-1', name: 'Guest Copy', source: 'local' });
  const userCloud = makeList({
    id: 'cloud-1',
    name: 'User Custom NBFC',
    source: 'firestore',
    ownerId: 'user-2',
  });

  // Guest sees Admin list (read-only) + their own local custom list
  const forGuest = mergeEffectivePeerLists({
    isSignedIn: false,
    cloudPeerLists: [],
    workspacePeerLists: [adminList, guestLocal],
  });
  assert.deepEqual(
    forGuest.map((l) => `${l.id}:${l.source}`).sort(),
    ['admin-1:admin', 'local-1:local'],
  );

  // Signed-in non-admin Google user sees Admin list (read-only) + their own Firestore custom list
  const forOtherGoogleUser = mergeEffectivePeerLists({
    isSignedIn: true,
    cloudPeerLists: [userCloud],
    workspacePeerLists: [adminList, guestLocal],
  });
  assert.deepEqual(
    forOtherGoogleUser.map((l) => `${l.id}:${l.source}`).sort(),
    ['admin-1:admin', 'cloud-1:firestore'],
  );
});
