# SkillBridge AI Security Specification

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections is owned strictly by `userId`. Only an authenticated Google user with `request.auth.uid == userId` and `request.auth.token.email_verified == true` may read or write.
2. PII (`email`, `displayName`, `photoURL`) resides strictly on `/users/{userId}` with owner-only `get` access and zero `list` access.
3. All document IDs (`userId`, `resumeId`, `analysisId`, `roadmapId`, `courseId`, `projectId`, `skillId`, `versionId`, `messageId`, `entryId`) must satisfy `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
4. Immutable ownership fields (`uid`, `ownerId`, `createdAt`) cannot be reassigned after document creation.
5. All creation and update timestamps must equal `request.time`.
6. Every `allow create` validates exact required and allowed keys (`hasAll` + `hasOnly`), and every `allow update` wraps a validation helper and constrains `affectedKeys().hasOnly(...)`.
7. `allow list` on every subcollection explicitly checks `resource.data.ownerId == request.auth.uid` as well as path ownership `isOwner(userId)`.
8. Server-side AI routes (`/api/*`) verify the caller's Firebase ID token via `firebase-admin` `verifyIdToken`.

## Dirty Dozen Adversarial Payloads
1. **Cross-user read**: Authenticated User B attempts `get(/users/userA)` -> `PERMISSION_DENIED`.
2. **Unverified email spoof**: Token with `email_verified: false` attempts `create(/users/userA)` -> `PERMISSION_DENIED`.
3. **Owner ID spoofing**: User A creates `/users/userA/resumes/r1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow field injection**: User A creates `/users/userA` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Blanket list scraping**: User B executes `list(/users/userA/resumes)` -> `PERMISSION_DENIED`.
6. **ID poisoning**: User A writes `/users/userA/resumes/` with 500-char ID or invalid characters (`../hack`) -> `PERMISSION_DENIED`.
7. **Timestamp forgery**: User A creates `/users/userA/timeline/t1` with client timestamp instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
8. **Immutable field mutation**: User A updates `/users/userA/resumes/r1` changing `ownerId` -> `PERMISSION_DENIED`.
9. **Value poisoning**: User A updates `/users/userA/analyses/a1` setting `baseScore: 999` or string `"high"` -> `PERMISSION_DENIED`.
10. **Unbounded text denial-of-wallet**: User A submits 200KB `text` to `/users/userA/chatMessages/m1` -> `PERMISSION_DENIED`.
11. **Invalid enum state**: User A sets `courseProgress.status = "hacked"` or `projects.status = "AutoCertified"` -> `PERMISSION_DENIED`.
12. **Terminal state overwrite**: User A attempts to revert or tamper with an immutable `verifiedSkills` record -> `PERMISSION_DENIED`.
