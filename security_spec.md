# Security Specification (Payload-First TDD)

## 1. Data Invariants
1. Every document in `/orders/{orderId}` must be owned by a verified authenticated user (`ownerId == request.auth.uid`).
2. `orderNumber`, `ownerId`, and `createdAt` are immutable after order creation.
3. Timestamps (`createdAt`, `updatedAt`) must strictly equal `request.time`.
4. PII (`customerName`, `customerPhone`, `customerEmail`, `ownerEmail`) is strictly isolated: only the order's `ownerId` or a verified workshop admin (`geodecorcnc@gmail.com` with `email_verified == true` or `/admins/{uid}`) may read (`get`/`list`) orders.
5. Terminal states (`status == 'completed'` or `status == 'cancelled'`) lock orders against further edits by non-admin owners.
6. Non-admin owners can only edit order specifications while `status == 'new'`; only admins may transition `status` to `review`, `in_production`, `completed`, or `cancelled`.
7. Arrays are strictly bounded (`parts.size() <= 25`, `drawingElements.size() <= 120`) and validated for map structure on index 0 when non-empty.
8. All document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters long.
9. Shadow fields (undeclared extra properties) are rejected via `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Create**: `ownerId: "victim-uid"` when `request.auth.uid == "attacker-uid"`.
2. **Shadow Field Injection on Create**: Valid order payload plus `isApproved: true`.
3. **Unverified Admin Email Spoof**: Request with `email: "geodecorcnc@gmail.com"` and `email_verified: false`.
4. **Client Timestamp Forgery**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
5. **Status State Shortcutting**: Owner sets `status: "completed"` on create (must be `"new"`).
6. **Privilege Escalation Update**: Non-admin owner updates `status` from `"new"` to `"in_production"`.
7. **Immutable Field Mutation**: Update payload modifies `orderNumber` or `ownerId`.
8. **Terminal State Tampering**: Non-admin owner updates a `"completed"` order.
9. **Resource Poisoning (ID)**: Document creation at `/orders/bad$id!...` or 200-char ID.
10. **Array Exhaustion**: Order with `parts.size() == 26` or `drawingElements.size() == 121`.
11. **PII Cross-User Read**: User B calls `get` or `list` on User A's `/orders/{orderId}`.
12. **Type Poisoning**: `thicknessMm: "eighteen"` or `sheetCount: -5` or `customerName: "A"`.
