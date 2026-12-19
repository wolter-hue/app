# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Strict Ownership & Email Verification**: All user data lives under `/users/{userId}/...` and can only be read or written by an authenticated user whose `request.auth.uid == userId` AND `request.auth.token.email_verified == true`.
2. **PII Isolation**: User email and display name live in `/users/{userId}/private/info` with zero public or cross-user read access.
3. **Referential Integrity (Master Gate)**:
   - A `Transcript` cannot be created unless its parent `Project` exists at `/users/{userId}/projects/{projectId}` and `projectId` matches the path.
   - A `CodedSegment` cannot be created unless both its parent `Project` and referenced `Transcript` exist.
4. **Immutable Ownership & Timestamps**: `id`, `ownerId`, `projectId`, and `createdAt` are immutable after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Payloads**: Every string and array is strictly size-bounded to prevent denial-of-wallet resource exhaustion.
6. **30-Day Soft-Delete Integrity**: `deletedAt` can only transition from `null` to `request.time` (moving to Trash) or from a timestamp back to `null` (restoring from Trash) via explicit action-based update gates.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Project Read**: Anonymous/unauthenticated user attempts `get` or `list` on `/users/u1/projects`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts to create a project. Expected: `PERMISSION_DENIED`.
3. **Cross-User Spoofing**: User `u2` (`email_verified: true`) attempts to read or write `/users/u1/projects/p1` with `ownerId: "u1"`. Expected: `PERMISSION_DENIED`.
4. **OwnerId Hijack**: User `u1` creates `/users/u1/projects/p1` with `ownerId: "u2"`. Expected: `PERMISSION_DENIED`.
5. **Shadow Ghost Field**: User `u1` sends `isAdmin: true` or `extraField: 123` on project creation or update. Expected: `PERMISSION_DENIED`.
6. **ID Poisoning**: User `u1` attempts write with a 300-char or invalid-character (`../hack`) `projectId`. Expected: `PERMISSION_DENIED`.
7. **Forged Timestamp**: User `u1` supplies a past `createdAt` or `updatedAt` instead of `request.time`. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Mutation**: User `u1` attempts to change `createdAt` or `ownerId` during project update. Expected: `PERMISSION_DENIED`.
9. **Orphaned Transcript**: User `u1` attempts to create a transcript under a non-existent `projectId`. Expected: `PERMISSION_DENIED`.
10. **Orphaned CodedSegment**: User `u1` attempts to create a coded segment referencing a non-existent `transcriptId`. Expected: `PERMISSION_DENIED`.
11. **Oversized Array / String**: User `u1` submits `codes` array with >60 items or `name` >160 chars. Expected: `PERMISSION_DENIED`.
12. **Invalid Segment Range**: User `u1` creates a `CodedSegment` where `endOffset <= startOffset` or `startOffset < 0`. Expected: `PERMISSION_DENIED`.
