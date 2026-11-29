# Firestore Security Specification — EquityPeerPace Multi-User (Step 3)

## 1. Data Invariants
1. **PII Isolation (`/users/{userId}`)**: User email and profile records are strictly private to the owner (`request.auth.uid == userId`) or a verified Admin. Other signed-in or anonymous users cannot read or list `/users`.
2. **Per-User Chart Settings (`/userSettings/{userId}`)**: Each user can only read, create, update, or delete their own chart settings (`ownerId == userId == request.auth.uid`). `paneMetrics` is bounded to `1..48` string keys.
3. **Peer List Ownership & Gallery Isolation (`/peerLists/{listId}`)**:
   - Anyone (including unauthenticated visitors and other users) may read/list peer lists ONLY where `resource.data.visibility == 'public'`.
   - Private peer lists (`visibility == 'private'`) are readable/listable strictly by their owner (`resource.data.ownerId == request.auth.uid`) or a verified Admin (on `get`).
   - Creating a peer list requires a verified Google account (`email_verified == true`), matching `ownerId == request.auth.uid`, valid `id == listId`, bounded `tickers` (`1..15` strings), `cloneCount == 0`, and server timestamps (`request.time`).
   - Updating a peer list preserves immutable `id`, `ownerId`, and `createdAt`, requires `updatedAt == request.time`, and allows either:
     - Owner/Admin content edit (`affectedKeys().hasOnly(...)` excluding `id`, `ownerId`, `createdAt`, `cloneCount`), OR
     - Verified user cloning a `public` list (`affectedKeys().hasOnly(['cloneCount', 'updatedAt'])` with `cloneCount == existing.cloneCount + 1`).
4. **Admin Escalation Prevention (`/admins/{userId}`)**: Regular users cannot write to `/admins` or self-assign admin privileges. Bootstrapped admin is restricted strictly to verified email `chaudhari20000101@gmail.com` (`email_verified == true`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on PeerList Create**: User A attempts to create `/peerLists/list_spoof` with `ownerId: "user_B"`.
2. **Ghost/Shadow Field Injection on Create**: User A creates `/peerLists/list_shadow` with extra field `isAdmin: true`.
3. **Ghost/Shadow Field Injection on Update**: User A updates their own peer list adding `verifiedByAdmin: true`.
4. **Private Peer List Read by Non-Owner**: User B calls `get(/peerLists/private_A)` where `visibility == "private"` and `ownerId == "user_A"`.
5. **Private Peer List List/Scrape**: User B runs an unfiltered `list` query on `/peerLists` without filtering `visibility == "public"` or `ownerId == "user_B"`.
6. **PII Leak Attempt**: User B calls `get(/users/user_A)` to read User A's email address.
7. **Unverified Admin Email Spoof**: Caller presents token with `email: "chaudhari20000101@gmail.com"` and `email_verified: false` attempting to delete User A's peer list.
8. **Immutable Field Tampering**: User A updates their own peer list attempting to change `ownerId` or `createdAt`.
9. **Client Timestamp Forgery**: User A creates a peer list with backdated `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
10. **Denial-of-Wallet Oversized Tickers / ID Poisoning**: User A attempts to create `/peerLists/<200-char-invalid-id>` or `tickers` array with 50 elements or 500-char `name`.
11. **Clone Count Tampering / Private Clone**: User B attempts to increment `cloneCount` on a `private` peer list, or jump `cloneCount` by `+100` on a `public` list, or modify `name` while cloning.
12. **Privilege Escalation on `/admins`**: Non-admin User A attempts to write `/admins/user_A` to grant themselves admin rights.
