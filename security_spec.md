# UstiChat Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation:** `email` lives strictly in `/userPrivate/{uid}` (owner-only read). Public profiles in `/users/{uid}` never contain `email`, `statusMood`, or `friendIds`.
2. **Exact-Email Friend Lookup (No Scraping):** `/emailDirectory/{emailHash}` uses a 64-char SHA-256 hex digest as its document ID and forbids `list` queries completely.
3. **Chatted-Only Status Privacy:** `/userStatuses/{uid}` is readable only by its owner or a user who has an active `/chatLinks/{pairId}` document (`active == true`).
4. **Chatted-Only Story Privacy:** `/stories/{storyId}` `list` and `get` queries strictly enforce `request.auth.uid in resource.data.chattedAudienceIds` (or `authorId == request.auth.uid`).
5. **Conversation Membership Gate:** All reads/writes on `/conversations/{convId}/messages/{msgId}` and `/conversations/{convId}/typing/{uid}` verify membership in parent `/conversations/{convId}`.
6. **Immutable Ownership & Timestamps:** `uid`, `authorId`, `createdBy`, and `createdAt` cannot be spoofed on create or modified on update. Timestamps enforce `request.time`.
7. **Strict Key Allowlists & Bounds:** Every entity enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, `.size()` bounds on every string and array, and `isValidId()` on single-document operations.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **PII Read Attack:** User B calls `get /userPrivate/userA` -> DENIED (`isOwner(uid)` fails).
2. **Email Scraping Attack:** User B calls `list /emailDirectory` -> DENIED (`allow list: if false`).
3. **Unchatted Status Read:** User B (no active `chatLink`) calls `get /userStatuses/userA` -> DENIED (`hasActiveChatLink` false).
4. **Unchatted Story Read:** User B (not in `chattedAudienceIds`) calls `get /stories/storyA` or `list /stories` without matching filter -> DENIED.
5. **Shadow Field Injection:** Create `/users/userA` with extra field `isAdmin: true` -> DENIED (`hasOnly` rejects ghost key).
6. **Identity Spoofing on Message:** User A creates message in DM with `authorId: "userB"` -> DENIED (`incoming().authorId == request.auth.uid`).
7. **Non-Member Message Snooping:** User C calls `list /conversations/dm_A_B/messages` -> DENIED (`isConversationMember` fails).
8. **Foreign Message Deletion:** User B calls `delete /conversations/dm_A_B/messages/msgByA` -> DENIED (`existing().authorId == request.auth.uid` fails).
9. **ID Poisoning:** Create `/stories/` with 1500-char junk ID or slashes -> DENIED (`isValidId` fails).
10. **Timestamp Spoofing:** Create `/stories/s1` with client `createdAt` from year 2099 -> DENIED (`createdAt == request.time`).
11. **Value Poisoning:** Update `/users/userA` with `displayName` of 500 chars or boolean -> DENIED (`isValidPublicProfile`).
12. **Unverified Email Write:** Write with `request.auth.token.email_verified == false` -> DENIED (`isVerified()` fails).
