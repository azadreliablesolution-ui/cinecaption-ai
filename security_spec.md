# CineCaption AI Security Specification (Firestore Rules)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path denies all reads and writes (`allow read, write: if false;`).
2. **Verified Google Identity Only**: Every authenticated read/write requires `request.auth != null`, non-anonymous provider, and `request.auth.token.email_verified == true`.
3. **Owner Super Admin**: Only `request.auth.token.email_verified == true && request.auth.token.email == 'azad.reliablesolution@gmail.com'` holds Owner Admin privileges.
4. **Zero Self-Elevation**: Regular users can ONLY create their own `/users/{uid}` document with `role == 'user'`, `status == 'active'`, `email == request.auth.token.email`, `uid == request.auth.uid`, and `totalSessions == 1`. They can NEVER modify `role`, `status`, `uid`, `email`, or `createdAt`.
5. **PII Isolation**: `/users/{userId}` `get` is restricted to `request.auth.uid == userId || isOwnerAdmin()`. `/users` `list` is restricted strictly to `isOwnerAdmin()`.
6. **Blocked Account Lockout**: Users whose `/users/{uid}.status == 'blocked'` are blocked from updating their profile, creating/updating projects, or writing activity logs.
7. **User Workspace Isolation**: `/users/{userId}/projects/{projectId}` and `/users/{userId}/activity/{dateKey}` require `ownerUid == request.auth.uid`, parent doc existence via `exists()`, active status on parent doc, and strict `resource.data.ownerUid == request.auth.uid || isOwnerAdmin()` checks on `list`.
8. **Immutable Audit Logs**: `/adminLogs/{logId}` allows `get`, `list`, and `create` ONLY for `isOwnerAdmin()`, and denies `update` and `delete` permanently.
9. **Temporal & Size Bounds**: Every string field enforces `.size() <= MAX`, every ID passes `isValidId()`, and timestamps (`createdAt`, `updatedAt`, `lastLoginAt`) must equal `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Be Denied)
1. **Unauthenticated read**: `GET /users/uid123` with `auth = null` -> `PERMISSION_DENIED`.
2. **Anonymous user profile create**: `CREATE /users/anon1` with `sign_in_provider = 'anonymous'` -> `PERMISSION_DENIED`.
3. **Spoofed Owner email (unverified)**: `LIST /users` with `email = 'azad.reliablesolution@gmail.com', email_verified = false` -> `PERMISSION_DENIED`.
4. **Self-promotion on signup**: `CREATE /users/attacker` with `role = 'owner'` -> `PERMISSION_DENIED`.
5. **Self-promotion on update**: `UPDATE /users/attacker` changing `role` from `'user'` to `'owner'` -> `PERMISSION_DENIED`.
6. **Self-unblock**: `UPDATE /users/blockedUid` changing `status` from `'blocked'` to `'active'` -> `PERMISSION_DENIED`.
7. **Shadow field injection**: `CREATE /users/uid1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
8. **Cross-user PII read**: `GET /users/victimUid` as `otherUserUid` -> `PERMISSION_DENIED`.
9. **Blanket user directory scrape**: `LIST /users` as regular user -> `PERMISSION_DENIED`.
10. **Cross-user project access**: `CREATE /users/victimUid/projects/p1` as `attackerUid` -> `PERMISSION_DENIED`.
11. **Oversized string / ID poisoning**: `CREATE /users/uid1/projects/<2000-char-id>` or `title` > 160 chars -> `PERMISSION_DENIED`.
12. **Timestamp spoofing & audit tampering**: `UPDATE /users/uid1` with client-forged `updatedAt != request.time`, or `DELETE /adminLogs/log1` even by owner -> `PERMISSION_DENIED`.
