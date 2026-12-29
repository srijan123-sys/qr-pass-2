# QR Pass Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants
1. **Identity Ownership**: A `QrPass`, `ScanLog`, `Donation`, or `SupporterEntry` cannot be created with an `ownerId` / `donorUid` differing from `request.auth.uid`.
2. **Email Verification Gate**: All authenticated writes require `request.auth.token.email_verified == true`.
3. **Role Immutability & No Self-Admin**: Users registering under `/users/{userId}` can only set `role == 'member'` and can never elevate `role` on update.
4. **PII Isolation**: `/users/{userId}`, `/passes/{passId}` (contains `holderEmail`), and `/donations/{donationId}` (contains `donorEmail`) are strictly readable only by the document owner or verified admin. `/supporters/{supporterId}` contains zero PII (no email/phone/address) and enforces `isPublic == true`.
5. **Referential Integrity on Scan Logs**: A `/scanLogs/{logId}` entry cannot be created unless `/passes/{passId}` exists and is owned by `request.auth.uid` (or the caller is admin).
6. **Terminal State Locking**: Once a `QrPass` reaches `status == 'revoked'` or `status == 'expired'`, non-admin owners cannot transition it back to `active` or `checked_in`.
7. **Immutable Audit & Receipt Records**: `/scanLogs/{logId}` and `/donations/{donationId}` cannot be updated or deleted after creation.
8. **Temporal Integrity**: `createdAt`, `updatedAt`, and `scannedAt` must match `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation on Signup**: `POST /users/{uid}` with `role: "admin"` -> MUST return `PERMISSION_DENIED`.
2. **Shadow Field Injection on Pass Create**: `POST /passes/{passId}` with extra ghost field `isVerifiedAdmin: true` -> MUST return `PERMISSION_DENIED`.
3. **Identity Spoofing on Pass Create**: `POST /passes/{passId}` with `ownerId: "victim-uid"` -> MUST return `PERMISSION_DENIED`.
4. **ID Poisoning Attack**: `POST /passes/<200-char-invalid-id>` -> MUST return `PERMISSION_DENIED`.
5. **Email Spoofing (Unverified Admin Email)**: Request with `email: "thewisdom620@gmail.com"` and `email_verified: false` -> MUST return `PERMISSION_DENIED`.
6. **PII Blanket Read on Donations**: Non-owner `GET /donations/{otherDonationId}` -> MUST return `PERMISSION_DENIED`.
7. **Unscoped List Scraping on Passes**: Non-owner `LIST /passes` without `where('ownerId', '==', uid)` -> MUST return `PERMISSION_DENIED`.
8. **Orphaned Scan Log**: `POST /scanLogs/{logId}` referencing non-existent `passId: "does_not_exist"` -> MUST return `PERMISSION_DENIED`.
9. **Cross-Tenant Scan Log Forgery**: `POST /scanLogs/{logId}` referencing another user's existing `passId` -> MUST return `PERMISSION_DENIED`.
10. **Terminal State Unlocking**: Non-admin `UPDATE /passes/{revokedPassId}` attempting to set `status: "active"` -> MUST return `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: `UPDATE /passes/{passId}` setting `checkInCount: "999"` (string instead of int) or `holderName` > 100 chars -> MUST return `PERMISSION_DENIED`.
12. **Donation Tampering / Receipt Alteration**: `UPDATE /donations/{donationId}` changing `amount` or `DELETE /donations/{donationId}` -> MUST return `PERMISSION_DENIED`.
