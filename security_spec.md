# Security Specification for X-Degan EDU Firestore Integration

This document defines the security boundaries, invariants, and threat models for the Google Firestore database of the **X-Degan EDU** application, focusing on the `ll1login` collection.

---

## 1. Data Invariants

1. **Identity Isolation**: A user can only read, create, or update their own document under `ll1login/{email}` unless they are a `Superadmin` or `Admin`.
2. **Role Immutability**: A standard user cannot change or upgrade their own `role`. Modifying the `role` field is strictly limited to authenticated administrators/superadmins.
3. **Immortality of Creation Timestamps**: The `createdAt` field must be immutable after a document is created.
4. **Temporal Authenticity**: All `lastLogin` updates must be verified against the server-generated time (`request.time`). Client-provided arbitrary timestamps are rejected.
5. **Format Validation**: Document IDs must represent valid email formats, and string fields (like `name`) must be size-bounded to prevent Denial of Wallet storage attacks.

---

## 2. The "Dirty Dozen" Malicious Payloads

The following payloads attempt to violate security constraints and must be rejected with `PERMISSION_DENIED` by the Firestore Security Rules.

### Attack Tier 1: Privilege Escalation & Self-Role Assignment
1. **Self-Promote to Superadmin (Create)**: An unauthenticated or standard user attempts to register their own mapping with role `Superadmin`.
   ```json
   {
     "email": "malicious.user@gmail.com",
     "name": "Malicious User",
     "role": "Superadmin",
     "createdAt": "2026-07-11T12:00:00.000Z"
   }
   ```
2. **Self-Promote to Superadmin (Update)**: A user with `Guru` role attempts to update their own document to become `Superadmin`.
   ```json
   {
     "role": "Superadmin"
   }
   ```

### Attack Tier 2: Identity Spoofing & Email Hijacking
3. **Impersonate Another User (Write)**: Logged in as `attacker@gmail.com`, attempting to create or write to `ll1login/victim@gmail.com`.
   ```json
   {
     "email": "victim@gmail.com",
     "name": "Victim User",
     "role": "Guru",
     "createdAt": "2026-07-11T12:00:00.000Z"
   }
   ```
4. **Impersonate Another User (Read)**: Logged in as `attacker@gmail.com`, trying to read the private login details of `victim@gmail.com`.
5. **Spoof Unverified Email**: Attempting to read/write under an email that is not verified in Firebase Auth (`email_verified == false`).

### Attack Tier 3: Payload Exceedance & Denial of Wallet
6. **Junk Fields Injection (Shadow Update)**: Attempting to insert an unauthorized "ghost field" like `isVerified: true` or `isAdmin: true` into the document.
   ```json
   {
     "email": "user@sekolah.sch.id",
     "name": "Ahmad",
     "role": "Guru",
     "createdAt": "2026-07-11T12:00:00.000Z",
     "isVerified": true
   }
   ```
7. **Gigantic Name Poisoning**: Attempting to set a `name` string larger than 128 characters to deplete project storage.
8. **Malicious Document ID (ID Poisoning)**: Creating a document with a 1.5KB string or path-injected characters as a Document ID instead of a valid email address.

### Attack Tier 4: Timestamp & Immutable Key Tampering
9. **Fake Creation Time**: Attempting to hardcode an arbitrary or historical `createdAt` date instead of relying on the server timestamp.
10. **Tamper with Registration Date (Update)**: Attempting to update the immutable `createdAt` timestamp.
11. **Future LastLogin Timestamp**: Attempting to send a future `lastLogin` string to bypass logging chronologies.

### Attack Tier 5: Unauthorized Account Deletions
12. **Malicious Deletion**: A logged-in `Guru` user attempting to delete another user's login document or their own without proper administrative elevation.

---

## 3. Test Runner Design

The security assertions are verified programmatically using the following test matrix:

| Test Case | Actor | Action | Target Path | Expected Result |
|---|---|---|---|---|
| Unauthenticated Read | Anonymous | Read | `ll1login/any@gmail.com` | `PERMISSION_DENIED` |
| Read Own Data | User A (verified) | Read | `ll1login/user_a@gmail.com` | `ALLOW` |
| Read Other Data | User A (verified) | Read | `ll1login/user_b@gmail.com` | `PERMISSION_DENIED` |
| Write Own Role (Promotion) | User A (verified) | Update | `ll1login/user_a@gmail.com` | `PERMISSION_DENIED` |
| Write Own Info (Non-Role) | User A (verified) | Create | `ll1login/user_a@gmail.com` | `ALLOW` |
| Admin Edit Other Role | Admin | Update | `ll1login/user_b@gmail.com` | `ALLOW` |
