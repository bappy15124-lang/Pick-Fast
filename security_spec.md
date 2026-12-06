# PICE FAST Security Specification (Payload-First TDD — Customer, Rider & Restaurant Panel)

## 1. Data Invariants

1. **Identity, Account Status & Role Integrity**:
   - Every user profile under `/users/{userId}` and `/users/{userId}/private/profile` must have `uid == request.auth.uid == userId`.
   - Regular users may only initialize `/users/{userId}` with `activeMode == 'customer'` and `status == 'active'`; they cannot alter their own `status` to bypass `'suspended'` or `'blocked'` bans.
   - Regular users may only initialize `/user_roles/{userId}` with `roles: ['customer']`.
2. **Join Rider & Restaurant Business Verification**:
   - `/rider_applications` and `/restaurant_applications` allow applicants to create only with `status == 'pending'`; only Admin approves into `/riders/{uid}` or `/restaurants/{restaurantId}` and grants `'rider'` or `'restaurant'` roles.
   - Confidential business verification details (NID, trade license, payout channel/account, document names) stay isolated in `/restaurant_applications/{applicationId}`, readable only by `applicantUid` or Admin.
   - Restaurant Owners cannot self-approve applications, create `/restaurants/{restaurantId}` directly, clear `'paused_by_admin' | 'suspended'`, or alter `rating`, `reviewCount`, `commissionRate`, `isFeatured`, `isNew`, or `ownerId`.
3. **PII Isolation & Self-Owned Subcollections**:
   - Email, phone, wallet balance, saved addresses (`/users/{uid}/addresses`), and saved favorites (`/users/{uid}/favorites`) are isolated to owner or admin.
4. **Order Integrity, Kitchen Progression & Rider Handover**:
   - Orders cannot be created if user account status is `'suspended'` or `'blocked'`, or if `/restaurants/{restaurantId}` does not exist.
   - Verified restaurant owners or active staff (`isRestaurantMember(restaurantId)`) can list orders strictly for their own `restaurantId`, advance `placed -> confirmed -> preparing -> ready_for_pickup`, reject `placed -> rejected` with a reason, or handle `cancellation_requested -> cancelled | confirmed`.
   - Approved online riders claim `ready_for_pickup` orders and progress `rider_assigned -> picked_up -> on_the_way -> delivered`.
5. **Financial Settlements & Notifications**:
   - `/restaurant_settlement_requests/{requestId}` allows verified restaurant owners to submit `'pending'` settlement requests only for their own `restaurantId`; only Admins can approve/reject/mark paid.
   - Both assigned riders and restaurant members for `orderId` may send `'order'` notifications to that order's `customerId` only.

## 2. The "Dirty Dozen" Attack Payloads (Updated)

1. **Self-Privilege Escalation**: User writes `/user_roles/{uid}` with `roles: ['customer', 'restaurant', 'admin']` -> **DENIED**.
2. **Restaurant Self-Approval**: Applicant updates `/restaurant_applications/{id}` setting `status: 'approved'` or creates `/restaurants/{id}` directly -> **DENIED** by `isAdmin()`.
3. **Cross-Restaurant Order Tampering**: Owner of Restaurant A accepts or modifies an order belonging to Restaurant B -> **DENIED** by `isRestaurantMember(existing().restaurantId)`.
4. **Restaurant Bypassing Admin Suspension**: Suspended restaurant owner updates `/restaurants/{id}` setting `status: 'open'` or `isOpen: true` while `existing().status in ['paused_by_admin', 'suspended']` -> **DENIED**.
5. **Restaurant Rating / Commission Manipulation**: Restaurant owner updates `/restaurants/{id}` modifying `rating`, `reviewCount`, or `commissionRate` -> **DENIED** by `affectedKeys().hasOnly(...)`.
6. **Settlement Self-Approval**: Restaurant owner creates `/restaurant_settlement_requests/{id}` with `status: 'paid'` or updates their pending request to `'paid'` -> **DENIED**.
7. **Unauthorized Staff Injection**: Non-owner writes `/restaurants/{id}/staff/{uid}` -> **DENIED** by `isRestaurantOwner(restaurantId)`.
8. **Notification Spam to Random Customer**: Restaurant owner creates `/notifications/{id}` targeting a user who has no order at that restaurant -> **DENIED**.
9. **Offline Rider Order Claim**: Approved rider with `isOnline: false` tries to claim `/orders/{orderId}` -> **DENIED**.
10. **Terminal State Mutation**: Non-admin modifies `'delivered'`, `'cancelled'`, `'delivery_failed'`, or `'rejected'` order -> **DENIED**.
11. **Resource Poisoning**: Oversized ID `> 128` chars or string exceeding `maxLength` -> **DENIED** by `isValidId()` / `.size()`.
12. **Blanket List Query Scraping**: Signed-in user lists `/restaurant_applications`, `/restaurant_settlement_requests`, or `/orders` without scoping to owned documents -> **DENIED** by `allow list` rules.
