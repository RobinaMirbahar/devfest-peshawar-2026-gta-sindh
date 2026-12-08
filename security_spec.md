# Vice Bay Online — Firestore Security Specification

## 1. Data Invariants
1. **Identity Ownership**: A document at `/publicProfiles/{uid}` can only be created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == uid`, and `request.resource.data.uid` must strictly equal `request.auth.uid`.
2. **Zero PII Exposure**: `/publicProfiles/{uid}` stores only gameplay callsign, accent color, and numerical gameplay metrics—never email, phone number, or address.
3. **Strict Schema & Bounds**: All strings enforce explicit `.size()` and regex constraints matching `firebase-blueprint.json`; numeric stats enforce realistic non-negative upper/lower bounds (`cash` in `[0, 999999999]`, `missionsCompleted` in `[0, 100000]`, `takedowns` in `[0, 100000]`, `highestWanted` in `[0, 5]`).
4. **Immutable Fields & Temporal Integrity**: `uid` and `createdAt` are immutable on update; `createdAt` must equal `request.time` on create, and `updatedAt` must equal `request.time` on both create and update.
5. **Query Enforcement**: `allow list` on `/publicProfiles` requires authentication and explicitly evaluates `resource.data.isPublic == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: Any operation with `request.auth == null`.
2. **Unverified Email Write**: Creating/updating `/publicProfiles/{uid}` with `email_verified: false`.
3. **Identity Spoofing (Path Mismatch)**: User A writing to `/publicProfiles/userB`.
4. **Identity Spoofing (Payload UID Mismatch)**: User A creating `/publicProfiles/userA` with `{ "uid": "userB", ... }`.
5. **Shadow / Ghost Field Injection**: Including extra key `{ "isAdmin": true }` or `{ "role": "superadmin" }` on create or update.
6. **ID Poisoning**: Path `{uid}` containing slashes, spaces, or > 128 characters.
7. **Callsign Size / XSS Poisoning**: Setting `callsign` to `"<script>alert(1)</script>"` or a 500-char string.
8. **Invalid Accent Color**: Setting `accentColor` to `"red"` or `"javascript:alert(1)"`.
9. **Stat Overflow / Negative Cash**: Setting `cash: -500` or `highestWanted: 99`.
10. **Immutable `createdAt` Tampering**: Updating `createdAt` after initial creation.
11. **Client Timestamp Forgery**: Providing a backdated timestamp instead of `request.time` for `updatedAt`.
12. **Blanket Private List Scraping**: Attempting to list profiles where `isPublic == false`.
