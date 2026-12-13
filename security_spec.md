# E-Litera Firestore Security Specification

## 1. Data Invariants
1. **Catalog Integrity**: Books and PromoCodes can only be created or deleted by verified Admins (`ammarashahira06@gmail.com` with `email_verified == true` or listed in `admins/{uid}`). Regular authenticated buyers can only decrement `stock` (max 10 units per write, never below 0) and increment `soldCount` during checkout.
2. **PII Isolation**: User private profile data (`email`, `phone`, `address`) lives in `/users/{userId}/private/profile` and is readable/writable strictly by `userId == request.auth.uid` or Admin. Orders contain shipping PII and are strictly readable only by the order owner (`resource.data.userId == request.auth.uid`) or Admin.
3. **Immutable Ownership & Timestamps**: `userId`, `createdAt`, and `orderNumber` cannot be altered after creation. All `createdAt` and `updatedAt` timestamps must match `request.time`.
4. **Relational Verification**: Product reviews must reference an existing `/books/{bookId}` document. Support chat messages require an existing parent `/supportChats/{chatId}` document and valid owner/admin authorization.
5. **Bounded Payloads**: Every string enforces `min/max` `.size()` bounds; order `items` arrays are bounded (`size() >= 1 && size() <= 20`).

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Order**: Creating an order with an extra ghost field `isAdminBypass: true` -> Blocked by `keys().hasOnly(...)`.
2. **Identity Spoofing on Review**: Authenticated user A submitting a review with `userId: "user_B"` -> Blocked by `incoming().userId == request.auth.uid`.
3. **Unverified Email Admin Spoof**: Token claiming admin email with `email_verified: false` -> Blocked by `request.auth.token.email_verified == true`.
4. **ID Poisoning**: Creating `/reviews/aaa...1500chars` -> Blocked by `isValidId(reviewId)`.
5. **Price Tampering / Catalog Manipulation**: Non-admin attempting to update `price` on `/books/book_algo_01` -> Blocked by `affectedKeys().hasOnly(['stock', 'soldCount', 'updatedAt'])`.
6. **Negative Stock Attack**: Buyer attempting to set `stock: -5` or inflate `stock: 9999` -> Blocked by `incoming().stock >= 0 && incoming().stock < existing().stock`.
7. **Orphan Review Creation**: Creating a review pointing to `bookId: "non_existent_book"` -> Blocked by `exists(/databases/$(database)/documents/books/$(incoming().bookId))`.
8. **Cross-Tenant PII Read**: Authenticated student B calling `get` or `list` on `/orders` belonging to student A -> Blocked by `resource.data.userId == request.auth.uid`.
9. **Timestamp Forgery**: Creating a note with backdated `createdAt` -> Blocked by `incoming().createdAt == request.time`.
10. **Role Self-Escalation**: Student writing to `/admins/{uid}` -> Blocked by global default-deny (`allow read, write: if false`).
11. **Terminal Order Tampering**: Non-admin trying to modify `shippingStatus` or `paymentStatus` on an existing order -> Blocked because order updates require `isAdmin()`.
12. **Support Chat Cross-Read**: Student B reading `/supportChats/student_A/messages/{msgId}` -> Blocked by Master Gate `isOwner(chatId) || isAdmin()`.
