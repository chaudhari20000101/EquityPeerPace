# Firestore Security Specification — EquityPeerPace Multi-User (Step 3)

## 1. Data Invariants
1. **PII Isolation (`/users/{userId}`)**: User email and profile records are strictly private to the owner (`request.auth.uid == userId`) or a verified Admin. Other signed-in or anonymous users cannot read or list `/users`.
2. **Per-User Chart Settings (`/userSettings/{userId}`)**: Each user can only read, create, update, or delete their own chart settings (`ownerId == userId == request.auth.uid`). `paneMetrics` is bounded to `1..48` string keys.
3. **Peer List Ownership & Gallery Isolation (`/peerLists/{listId}`)**:
   - Anyone (including unauthenticated visitors and other users) may read/list peer lists ONLY where `resource.data.visibility == 'public'`.
   - Private peer lists (`visibility == 'private'`) are readable/listable strictly by their owner (`resource.data.ownerId == request.auth.uid`) or a verified Admin (on `get`).
   - Creating a peer list requires a verified Google account (`email_verified == true`), matching `ownerId == request.auth.uid`, valid `id == listId`, non-empty `tickers` array (`>= 1` strings, no artificial 15-stock cap), bounded `name` (`1..140` chars) and `sectorTag` (`0..100` chars), `cloneCount == 0`, and server timestamps (`request.time`).
   - Updating a peer list preserves immutable `id`, `ownerId`, and `createdAt`, requires `updatedAt == request.time`, and allows either:
     - Owner/Admin content edit (`affectedKeys().hasOnly(...)` excluding `id`, `ownerId`, `createdAt`, `cloneCount`), OR
     - Verified user cloning a `public` list (`affectedKeys().hasOnly(['cloneCount', 'updatedAt'])` with `cloneCount == existing.cloneCount + 1`).
4. **Admin Escalation Prevention (`/admins/{userId}`)**: Regular users cannot write to `/admins` or self-assign admin privileges. Bootstrapped admin is restricted strictly to verified email `chaudhari20000101@gmail.com` (`email_verified == true`).
5. **Per-User Research State & Theses (`/userResearch/{userId}` and `/userResearch/{userId}/theses/{tickerId}`)**:
   - Strictly owner-isolated (`request.auth.uid == userId`, `email_verified == true` for writes). Non-owners and guests cannot read, list, write, or delete any research state or stock thesis note.
   - `/userResearch/{userId}` disables `list` (`allow list: if false;`), bounds `customMetrics` (`<= 30`), `savedLayouts` (`<= 30`), `collapsedSections` (`<= 8` keys), `promptPrefs` (`<= 8` keys), and `scenarioOverrides` (`<= 200` keys), and enforces native Maps/Lists (no JSON strings).
   - `/userResearch/{userId}/theses/{tickerId}` bounds `tickerId` via `isValidId()`, `ticker` (`1..24`), `conviction` and `stance` enums, optional finite non-negative `targetBuyPrice`/`targetExitPrice` (`<= 10000000`), `thesis` (`<= 4000`), `catalysts` (`<= 2000`), `risks` (`<= 2000`), immutable `ownerId`/`tickerId`, and `updatedAt == request.time`. `allow list` validates the bound parent wildcard `userId == request.auth.uid` with zero `get()` reads.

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
10. **Oversized Field / Empty Basket / ID Poisoning**: User A attempts to create `/peerLists/<200-char-invalid-id>`, an empty `tickers` array (`0` elements), a `500`-char `name` (`> 140`), or an oversized `200`-char `sectorTag` (`> 100`).
11. **Clone Count Tampering / Private Clone**: User B attempts to increment `cloneCount` on a `private` peer list, or jump `cloneCount` by `+100` on a `public` list, or modify `name` while cloning.
12. **Privilege Escalation on `/admins`**: Non-admin User A attempts to write `/admins/user_A` to grant themselves admin rights.
13. **Cross-User Research / Thesis Snooping**: User B attempts `get(/userResearch/user_A)`, `list(/userResearch/user_A/theses)`, or `setDoc(/userResearch/user_A/theses/TRENT)` targeting User A's workspace.
14. **Research State Shadow Field / Array Overflow**: User A writes an extra field `role: "admin"` or `customMetrics` with 31+ entries to `/userResearch/user_A`, or a `5000`-char `thesis` string (`> 4000`) to `/userResearch/user_A/theses/TRENT`.

## 3. MCP Server Security Boundary (`/mcp` & `server/mcp/auth.ts`)
1. **Guest Read-Only Default**: Unauthenticated callers on `POST/GET/DELETE /mcp` can execute only the 16 read-only cached analytics/query tools and read public/cached resources; all 11 write, upstream scrape, and AI extraction tools reject unauthenticated requests.
2. **Timing-Safe Write Authentication**: Write/fetch tools require either `Authorization: Bearer <MCP_API_KEY>` verified via constant-time `crypto.timingSafeEqual` or a verified Admin credential (Firebase Google Admin ID token or scrypt Admin session token). Setting `MCP_READ_ONLY=true` forces read-only operation globally.
3. **Input Hygiene & Secret Isolation**: All tool inputs are validated via Zod schemas, stock tickers and Screener `/market/` paths are restricted to allowlisted characters, `equitypeerpace://docs/{doc}` enforces an explicit document allowlist to prevent path traversal, and server secrets (`TURSO_AUTH_TOKEN`, `GEMINI_API_KEY`, `ADMIN_PASSCODE`, `MCP_API_KEY`) are never emitted in tool or resource payloads.
