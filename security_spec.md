# Security Specification & Payload-First Security TDD

## 1. Data Invariants

1. **Strict Personal Task Isolation**: A `PersonalTask` at `/users/{userId}/tasks/{taskId}` can only be read, listed, created, updated, or deleted by the verified Google-authenticated user whose `request.auth.uid == userId` and `ownerId == userId`.
2. **Verified Authentication Mandate**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: User email addresses and photo URLs are stored exclusively in `/users/{userId}/private/profile`, readable and writable only by the owner (`request.auth.uid == userId`). Shared list membership records never store email addresses.
4. **Master Gate for Collaborative Tasks**: Access to `/lists/{listId}` and `/lists/{listId}/tasks/{taskId}` requires active membership in `/lists/{listId}/members/{request.auth.uid}`. Removing a member synchronously revokes all read/write access.
5. **Atomic Membership Synchronization**: Creating a shared list or joining a shared list requires atomic batch creation of both `/lists/{listId}/members/{uid}` and `/users/{uid}/memberships/{listId}` enforced via `existsAfter()`.
6. **Temporal Integrity & Immutability**: `createdAt`, `updatedAt`, and `joinedAt` must equal `request.time` on creation/update; `ownerId`, `authorId`, `listId`, and `createdAt` are immutable after creation.
7. **Anti-Update-Gap & Strict Key Allowlists**: Every `create` verifies exact `hasAll` and `hasOnly` keys, and every `update` uses action-based `affectedKeys().hasOnly(...)` combined with full `isValid*()` entity validation.

## 2. The "Dirty Dozen" Attack Payloads

1. **Cross-User Personal Task Read/List** (`GET /users/victimUid/tasks/task1` as `attackerUid`) -> `PERMISSION_DENIED`
2. **Owner Spoofing on Personal Task Create** (`POST /users/attackerUid/tasks/t1` with `{ ownerId: "victimUid", ... }`) -> `PERMISSION_DENIED`
3. **Shadow Ghost Field Injection on Create** (`POST /users/u1/tasks/t1` with `{ ..., isAdmin: true }`) -> `PERMISSION_DENIED`
4. **Shadow Ghost Field Injection on Update** (`PATCH /users/u1/tasks/t1` with `{ completed: true, verifiedBySystem: true }`) -> `PERMISSION_DENIED`
5. **Unverified Email Spoof Attack** (`POST /users/u1/tasks/t1` with `auth.token.email_verified = false`) -> `PERMISSION_DENIED`
6. **Path ID Poisoning (Oversized/Invalid ID)** (`POST /users/u1/tasks/invalid$id_too_long_...`) -> `PERMISSION_DENIED`
7. **Value Poisoning on Title (1MB / >160 chars)** (`PATCH /users/u1/tasks/t1` with `{ title: "a".repeat(500), updatedAt: serverTimestamp() }`) -> `PERMISSION_DENIED`
8. **Client Timestamp Forgery** (`POST /users/u1/tasks/t1` with `{ createdAt: new Date(0), updatedAt: new Date(0) }`) -> `PERMISSION_DENIED`
9. **Immutable Owner Tampering on Update** (`PATCH /users/u1/tasks/t1` with `{ ownerId: "otherUid", completed: true, updatedAt: serverTimestamp() }`) -> `PERMISSION_DENIED`
10. **Shared List Direct Scraping (`list /lists`)** (`GET /lists` collection query by signed-in user) -> `PERMISSION_DENIED`
11. **Unauthorized Shared List Join with Wrong Invite Code** (`POST /lists/list1/members/attackerUid` with `{ inviteCode: "WRONG1", role: "editor" }`) -> `PERMISSION_DENIED`
12. **Privilege Escalation to Owner on Join** (`POST /lists/list1/members/attackerUid` with `{ inviteCode: "VALID1", role: "owner" }`) -> `PERMISSION_DENIED`
