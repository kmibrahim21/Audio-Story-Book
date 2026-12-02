# Security Specification — Puthighor Firestore Rules

## 1. Data Invariants
1. **Default Deny**: Every unspecified Firestore path is denied for both read and write.
2. **Admin-Only Writes**: Only a verified admin (`request.auth != null && request.auth.token.email_verified == true` and matching the bootstrapped admin email or `/admins/{uid}`) may create, update, or delete documents in `/books`, `/books/{bookId}/porbos`, or `/admins`.
3. **Public Catalog Scoping**: Unauthenticated and non-admin readers may only `get` or `list` documents where `resource.data.published == true`. Unpublished drafts are strictly hidden from non-admins.
4. **Master Gate & Relational Integrity**: A `porbo` document under `/books/{bookId}/porbos/{porboId}` MUST reference an existing parent `/books/{bookId}` document (`exists(...)` on create/update) and `incoming().bookId == bookId`.
5. **Immutable Audit Fields & Server Timestamps**: `createdAt` (on books/admins), `publishedAt` (on porbos), and `createdBy` must be set to `request.time` / `request.auth.uid` on create and remain immutable on update.
6. **Strict Schema & Volumetric Bounds**: No shadow/ghost keys allowed (`keys().hasAll(...) && keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update). All string lengths, numeric ranges, URL prefixes (`https://` or empty), and `pages` array size (`1..80`) are bounded.
7. **Path ID Hardening**: All single-document operations (`get`, `create`, `update`, `delete`) validate document IDs against `^[a-zA-Z0-9_\-]+$` (max 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Book Create**: Anonymous client attempts `create` on `/books/evil-book`.
2. **Unverified Admin Email Spoof**: User with admin email but `email_verified: false` attempts `create` on `/books/spoof-book`.
3. **Non-Admin User Book Write**: Verified non-admin user attempts `create` on `/books/user-book`.
4. **Shadow/Ghost Field Injection**: Admin attempts `create` on `/books/b1` with extra field `isSuperAdmin: true`.
5. **Identity Spoofing on `createdBy`**: Admin attempts `create` on `/books/b1` with `createdBy: "other-uid"`.
6. **Backdated Client Timestamp**: Admin attempts `create` on `/books/b1` with a client-supplied `createdAt` instead of `serverTimestamp()`.
7. **Invalid Category Value**: Admin attempts `create` on `/books/b1` with `category: "invalid-cat"`.
8. **XSS `javascript:` Cover URL**: Admin attempts `create` on `/books/b1` with `coverUrl: "javascript:alert(1)"`.
9. **Resource Poisoning via Oversized Title**: Admin attempts `create` on `/books/b1` with a 5,000-character `title`.
10. **Orphaned Porbo Write**: Admin attempts `create` on `/books/nonexistent-book/porbos/p1` where parent book does not exist.
11. **Mismatched `bookId` in Porbo**: Admin attempts `create` on `/books/book-1/porbos/p1` with `bookId: "book-2"`.
12. **Self-Assigned Admin Escalation**: Non-admin authenticated user attempts `create` on `/admins/{theirUid}` with `{ role: "admin" }`.
