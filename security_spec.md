# RoadWatch Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Operator Profile Ownership & Role Guard (`/users/{userId}`)**:
   - Only an authenticated, email-verified user matching `userId == request.auth.uid` (or a verified admin) may read or create their profile.
   - Self-registration MUST enforce `role == 'operator'` unless the caller is already a verified admin; operators cannot escalate `role` on create or update.
   - Zero PII (`email`, `phone`, `address`) is stored in `/users/{userId}`.
2. **Saved Incidents (`/incidents/{incidentId}`)**:
   - `ownerId` MUST match `request.auth.uid` on create and remain immutable on update.
   - `createdAt` MUST equal `request.time` on create and remain immutable on update; `updatedAt` MUST equal `request.time` on create and update.
   - Once an incident reaches the terminal state `status == 'cleared'`, non-admin updates are blocked.
   - `list` queries MUST evaluate `resource.data.ownerId == request.auth.uid || isAdmin()`.
3. **Triage Decisions (`/triage_decisions/{decisionId}`)**:
   - `ownerId` MUST match `request.auth.uid`; immutable once written (`allow update: if isAdmin()` only, or read/create/delete by owner).
   - Numeric bounds: `hazardProbability` and `categoryConfidence` within `[0, 1]`, `severityScore` within `[0, 3]`.
4. **Research Reports (`/research_reports/{reportId}`)**:
   - `ownerId` MUST match `request.auth.uid`; `reportMarkdown` bounded to `<= 30000` chars to prevent oversized payload abuse.
5. **Path ID Poisoning & Strict Keys**:
   - All document IDs (`userId`, `incidentId`, `decisionId`, `reportId`) MUST match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
   - Every create operation enforces `hasAll(...) && hasOnly(...)`; every update uses `affectedKeys().hasOnly(...)` inside named action gates wrapped by `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/incidents/INC-9001` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/incidents/INC-9001` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Role**: Create `/users/user_1` with `{ role: "admin" }` by non-admin -> `PERMISSION_DENIED`.
4. **Role Escalation Update**: Update `/users/user_1` changing `role` from `"operator"` to `"admin"` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Incident**: Create `/incidents/INC-9002` with `ownerId: "victim_uid"` while signed in as `"attacker_uid"` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: Create `/incidents/INC-9003` with extra field `isOfficialOverride: true` -> `PERMISSION_DENIED`.
7. **ID Poisoning Attack**: Create `/incidents/bad$id/../../../etc` or 200-char ID -> `PERMISSION_DENIED`.
8. **Timestamp Forgery**: Create `/incidents/INC-9004` with client-backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Update `/incidents/INC-9005` when existing `status == "cleared"` back to `"active"` as non-admin -> `PERMISSION_DENIED`.
10. **Value Poisoning / Type Mismatch**: Update `/incidents/INC-9006` `status` field with `12345` or 50KB title string -> `PERMISSION_DENIED`.
11. **Blanket List Scraping**: `list` query on `/incidents` or `/triage_decisions` as `user_b` reading `user_a`'s records without owner filter -> `PERMISSION_DENIED`.
12. **Admin Email Spoofing**: Claim admin privileges using matching admin email string when `email_verified == false` -> `PERMISSION_DENIED`.
