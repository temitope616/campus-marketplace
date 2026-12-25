# CampusCycle — Software Documentation

> The complete reference for how CampusCycle works: what it does, the rules it enforces, how every part is built, and how to run, deploy and maintain it.
> Live site: https://campus-marketplace-livid.vercel.app

---

## Contents

1. [What CampusCycle is](#1-what-campuscycle-is)
2. [Business rules](#2-business-rules)
3. [User journeys](#3-user-journeys)
4. [Admin dashboard](#4-admin-dashboard)
5. [Notifications (in-app, email and phone push)](#5-notifications)
6. [Money: wallet, escrow and fees](#6-money-wallet-escrow-and-fees)
7. [Technology stack](#7-technology-stack)
8. [Architecture](#8-architecture)
9. [Code organisation](#9-code-organisation)
10. [Database](#10-database)
11. [Security and privacy](#11-security-and-privacy)
12. [Configuration (environment variables)](#12-configuration-environment-variables)
13. [Running locally](#13-running-locally)
14. [Deploying](#14-deploying)
15. [Database migrations](#15-database-migrations)
16. [Testing](#16-testing)
17. [Maintenance tasks](#17-maintenance-tasks)
18. [Troubleshooting](#18-troubleshooting)
19. [Change history](#19-change-history)

---

## 1. What CampusCycle is

CampusCycle is an independent online marketplace where **students of Lagos State University (LASU), Ojo campus** buy and sell new and fairly used items: laptops, phones, textbooks, hostel appliances, fashion and more. It is not run by or affiliated with the university.

What makes it safer than buying in WhatsApp groups:

| Problem | How CampusCycle solves it |
|---|---|
| Fake sellers | Only students verified by an admin (LASU ID card + live photo) can sell. |
| Scam listings | Every listing must have a photo and is approved by an admin before buyers see it. |
| Paying and not receiving | Escrow: the buyer's money is held and only released to the seller when the buyer confirms receipt. |
| Hard to get the item | The buyer chooses: meet on Ojo campus, or Chowdeck delivery to their saved address. |
| Missing messages | In-app chat plus phone push notifications, even when the site is closed. |

**Roles**

| Role | Can do |
|---|---|
| Visitor | Browse and search listings, read pages. |
| User (signed up) | Everything above + chat, make offers, save favourites, top up wallet, buy, request verification. |
| Verified student | Everything above + list items for sale (unlimited). |
| Admin | Review verifications and listings, manage users (suspend, ban, **delete**), resolve reports and disputes, approve withdrawals. |
| Super admin | Everything above + change fees and platform settings. |

---

## 2. Business rules

These rules are enforced **on the server**, so they can't be skipped by editing the page in the browser.

### 2.1 Ojo campus only
- The marketplace serves **LASU Ojo campus only**. Other campuses (Epe, Ikeja/LASUCOM) are switched off.
- Meet-up locations are limited to spots on or around Ojo campus: Main gate, Faculty area, Library area, off-campus hostels in Iba and Ojo, and "Other spot around Ojo campus". Admins can rename or add spots (`campus_locations` table).
- Site text, page titles and emails say "LASU Ojo campus".

### 2.2 Sign-up requires full details
Every new account must give:

| Field | Rule | Why |
|---|---|---|
| Full name | Letters only, 2–80 characters | Must match the ID card |
| Email | Valid, confirmed by email link | Account recovery, receipts |
| Password | 8+ characters with a letter and a number | Security |
| WhatsApp number | Valid Nigerian number | Admin can contact the student |
| **Address** | 10–300 characters (hostel/street, room, landmark) | Chowdeck deliveries go here automatically |
| Face photo | Taken with the camera at sign-up (stored privately) | Admin compares it with the ID card later |
| Student status, department | Status required, department optional | Profile |

Users who signed up before the address rule see an **"Add your address"** reminder on their dashboard until they add one. Anyone can change their address at any time in **Settings → Delivery address**.

### 2.3 Verification: one method only
To sell, a student must be verified. There is **one** way to verify:
1. Enter the matric number.
2. Upload a photo of the **front of the LASU ID card**.
3. Take a **live photo** with the camera. On a phone this opens the front camera; on a laptop it opens the webcam. Uploading a saved picture is not allowed for this step.

An admin then compares the ID card, the live photo and the face taken at sign-up, and approves or rejects. After the decision, the ID card and live photo are **deleted** for privacy. A matric number can belong to only one verified account.

### 2.4 Listings
- **At least one photo is required.** The server rejects a listing without one (`listingSchema.images.min(1)`). Up to the admin-set maximum (default 6).
- **Every listing must be approved by an admin** before buyers can see it. This is always on and can't be switched off. A new listing goes to `pending`. Editing the title, description or photos of a live listing sends it back to `pending` for another check.
- Verified students can list **unlimited** items. A bot guard only blocks more than 60 new listings in an hour.
- Admins can delete any listing (with a reason the seller sees), unless it has a paid or disputed order.
- **Quantity**: every listing has a *Quantity available* (1–999), e.g. 5 identical pairs of shoes. The price is per piece. A buyer can buy several pieces, and the total is price × quantity. Each paid order takes its pieces out of stock. At 0 the listing shows as sold. A refund puts the pieces back. The seller can change the quantity at any time in **Edit listing**; adding pieces to a sold-out listing puts it back on sale. Quantity and price changes go live without re-approval.

### 2.4a Cart
- **Add to cart** on any listing (with the chosen quantity), then pay for everything at once on `/cart`. The header shows a cart icon with the number of items.
- The cart is never more than what's in stock. Items that sell out are flagged, and the buyer must remove them before paying.
- Paying the cart is **all-or-nothing** in one database transaction: if any item is no longer available, nothing is charged.
- Each cart item becomes **its own order** (one per listing), so each seller is paid separately when their buyer confirms.
- With delivery, the delivery fee is charged **once per seller**, since one rider carries all of that seller's items (`cartLines()` in [src/lib/fees.ts](../src/lib/fees.ts), used by both the page and the server so the total shown is the total charged).

### 2.4b Transaction PIN
- A **4-digit PIN** is required before money leaves the wallet: paying at checkout, paying the cart, and withdrawing to a bank.
- If a user has no PIN yet, the payment window first asks them to create one. Easy PINs (1234, 0000, 1111 …) are refused.
- **Stored encrypted (hashed)**: only a salted `scrypt` hash is saved in `transaction_pins` (separate from profiles). Nobody, including CampusCycle staff, can read a PIN, even with a copy of the database.
- **5 wrong attempts lock the PIN for 30 minutes.** No money moves on a wrong PIN.
- **Change** in Settings → Transaction PIN (needs the current PIN).
- **Forgot PIN**: Settings → "Forgot PIN? Reset by email". A one-time link is emailed to the account address. The new PIN can **only** be set from that link (`/dashboard/settings/reset-pin?token=…`), never inside the app without it. The link expires after 30 minutes, works once, and is stored only as a SHA-256 hash. Code: [src/lib/pin.ts](../src/lib/pin.ts), [src/features/wallet/pin-actions.ts](../src/features/wallet/pin-actions.ts).

### 2.4c "Sent out" before "Received"
- **Meetup orders:** after payment, the **seller** taps **"I've sent the package out"** once the item has left their hands. Only **after** that can the **buyer** see and tap **"I've received it"**, which releases the money to the seller. The server enforces this too, not just the screen. The auto-release clock (admin-set days, default 7) starts only when the seller marks it as sent.
- **Delivery orders:** there is no "sent" button. The item counts as sent when Chowdeck reports the rider has **picked it up**, and the buyer can confirm only once Chowdeck reports it **delivered**. If the buyer doesn't confirm, the money is released **24 hours after delivery** (see §2.5).
- An order that was never sent is never paid out automatically. The buyer can still report a problem at any time.

### 2.5 Delivery is the buyer's choice (Chowdeck Relay)
- Every listing supports both options. The **buyer** chooses at checkout:
  - **Meet on Ojo campus**: free; agree a public spot in chat.
  - **Chowdeck delivery**: CampusCycle books a Chowdeck rider through the **Chowdeck Relay API** and pays Chowdeck from its own Chowdeck wallet. Nobody uses the Chowdeck app.
- **Addresses.** Chowdeck needs a place it can find on a map, so the main field is an **area or street** (e.g. "Iba Road, Ojo"; hostel names often can't be found). Typed areas are sent with **", Ojo, Lagos"** added (or ", Lagos" if Ojo is already there) because Chowdeck's map search otherwise matches vague names far away: tested, "Unity Hostel" was priced ₦15,200 and "Unity Hostel, Ojo, Lagos" ₦2,800. Unknown text then lands on central Ojo, and the rider uses the directions and phone. There is also an optional **"Directions for the rider"** (landmark, gate, room) sent as the rider's note, and an optional **"Use my current location"** button (GPS coordinates, shown with their accuracy). All three are saved on the profile (Settings → Delivery address) and pre-filled, and both the buyer (drop-off) and the seller (pickup) can change them **for one order** without changing their saved address.
- **Price.** At checkout, CampusCycle asks Chowdeck for a live quote from the seller's pickup area to the buyer's drop-off. The buyer pays **rider cost + CampusCycle's delivery fee** (admin-set, default ₦200) upfront, held in escrow with the item price. Pay stays disabled until the quote is ready. If Chowdeck's price changed by the time the buyer pays, the new price is shown and the buyer pays again. If the price changes again when the rider is booked, **CampusCycle absorbs the difference**.
- **Booking.** The **seller** taps **"Request a rider"** on the order when the item is ready (confirming or changing the pickup area, directions and phone). CampusCycle re-quotes, checks Chowdeck's **rider hours** (sent with every quote: live sends 8am to 9pm Lagos time; the sandbox sends 8am to 5am overnight; outside them the seller is told when to try again, before any wallet check), checks its Chowdeck wallet and books. Several items from the same seller in one cart share **one rider**. If the seller doesn't request a rider within **3 days**, the order is cancelled automatically, the buyer gets a full refund and the seller gets a strike.
- **Tracking.** After booking, both people see the status and the Chowdeck **tracking link**. Only the **buyer** sees the 4-digit **delivery PIN**, which they give the rider at the door. Chowdeck also texts both phones (SMS + WhatsApp).
- **Status updates** arrive by Chowdeck webhook (`/api/chowdeck/webhook`), with a scheduled check (`/api/cron/deliveries`) and a check whenever someone opens their orders, so a missed webhook can't leave an order stuck.
- **Release.** Once Chowdeck reports it delivered, the seller is notified and the money is released when the buyer confirms, or automatically **24 hours** later unless the buyer reports a problem.
- **Cancelling.** Only the **seller** can cancel, and only **until the rider picks the item up**. If a rider was already booked, CampusCycle cancels it with Chowdeck (Chowdeck refunds our wallet), the buyer gets a full refund, and the seller gets a strike. The buyer can't cancel; they can report a problem.
- **Failed deliveries and fault.**

  | What happened | Who's at fault by default | What it costs |
  |---|---|---|
  | Chowdeck **rejected the booking before any rider accepted** (no rider found) | Nobody | The seller requests a rider again **for free** (CampusCycle pays). No strike. |
  | Failed **before pickup, after a rider accepted** (seller not ready or unreachable) | Seller | The seller requests a rider again; the **re-booking cost comes off their payout**. Strike. |
  | Failed **after pickup** (rider couldn't reach the buyer) | Buyer | The buyer can pay a **redelivery** from their wallet (with their PIN) within 48 hours. Otherwise an admin refunds the item only (the delivery fee isn't refunded). Strike. |
  | Rider's fault | Rider | No penalty (admin sets this). |

  Penalties only ever cover the **real cost** of the extra trip (no extra fine), and never more than the payout. Admins see Chowdeck's reason and can change who was at fault, which gives the penalty back.
- **Strikes.** Each fault above is a strike. **3 strikes in 30 days** alerts the admins; suspending is the admins' decision (never automatic).

### 2.6 Fees: deposits and withdrawals carry only Paystack's fee
| Money movement | Fee | Who pays |
|---|---|---|
| Wallet top-up (deposit) | **Only Paystack's card/bank fee.** CampusCycle adds nothing. | The person topping up. Works with either Paystack setting (Paystack → Settings → Preferences → transaction charges). **Recommended: the business pays the charges.** Then the Paystack page shows exactly the typed amount, and the wallet gets that amount minus the fee Paystack actually charged (read from Paystack after payment). If customers pay the charges instead, Paystack adds its fee on its own checkout page and the wallet gets the full typed amount. |
| Withdrawal to bank | **Only Paystack's transfer fee** (Paystack's published tiers: ₦10 / ₦25 / ₦50). CampusCycle adds nothing. | Taken from the withdrawal; the bank receives amount − fee. |
| Buying | No buyer service fee. Item price (+ rider cost + CampusCycle delivery fee, if delivery is chosen). | Buyer |
| Selling | CampusCycle commission (admin-set, currently 5%), taken when the sale completes. A re-booking caused by a missed pickup (a rider came and the seller wasn't ready) also comes off the payout. | Seller |
| Featured listing | Optional paid boost from the wallet. | Seller |

**No fee figure is shown before paying.** Paystack's fee can vary by card, bank and channel, and showing one number on CampusCycle and another on Paystack would hurt trust. Screens say only that Paystack's fee is deducted and CampusCycle adds none. After a top-up, the notification shows the amount paid and the amount credited.

The fee logic lives in one file, [src/lib/fees.ts](../src/lib/fees.ts) (`depositWalletCredit`, `estimatePaystackDepositFee` as a fallback only, `withdrawalTransferFee`, `computeOrderFees`), and the public wording lives in [src/lib/policy.ts](../src/lib/policy.ts). Check Paystack's current pricing on paystack.com before going live.

---

## 3. User journeys

### 3.1 Buyer
1. **Sign up** at `/register` (all fields in §2.2) → confirm email via the link.
2. **Turn on phone notifications** (dashboard banner or Settings).
3. **Browse** `/marketplace`: search, filter by category, condition and price, sort.
4. Open a listing → see how many are available, pick a quantity → **Buy now**, **Add to cart**, **Message the seller** or **Make an offer**.
5. **Top up the wallet** at `/dashboard/wallet` with Paystack (card, bank, USSD or transfer).
6. **Checkout** `/checkout/[id]` (one item, any quantity) or **`/cart`** (several items): choose **meetup or delivery**, review the summary, and pay from the wallet with the **transaction PIN**. The money is now held in escrow.
7. **Meetup:** wait for the seller to tap **"I've sent the package out"**. **Delivery:** wait for the seller to request a rider; then follow the tracking link and give the rider the **delivery PIN** shown on the order.
8. Receive the item → **Orders → "I've received it"**. The money is released to the seller. If there's a problem, **report it**: the money stays on hold while an admin decides. With no response, the money is released automatically (meetup: the admin-set days after "sent", default 7; delivery: 24 hours after Chowdeck delivers).

### 3.2 Seller
1. Sign up → **Profile → Student verification**: matric number + ID card + live photo.
2. Wait for admin approval. You get a notification and push alert.
3. **Sell** at `/sell`: photos (required), title, description, price (per piece), **quantity available**, condition, category, meet-up spot, contact preference → Submit. It waits for admin approval.
4. Once approved it's live. Chat with buyers and accept or decline offers. Change price or quantity any time in **Edit listing**.
5. When paid: **meetup** → arrange it in chat, then tap **"I've sent the package out"**. **Delivery** → tap **"Request a rider"** within 3 days when the item is ready, and be at the pickup spot when the rider comes.
6. After the buyer confirms (or the auto-release), the money (item price minus commission, minus any re-booking cost) lands in the wallet → **Withdraw** to a bank account with your PIN (Paystack transfer fee only).

### 3.3 Account settings (`/dashboard/settings`)
- Delivery address: area/street, optional directions for the rider, optional current location (edit any time)
- Transaction PIN: create, change, or reset by email link
- Phone notifications on/off for this device
- Email notification preference
- Change password
- Request account deletion

---

## 4. Admin dashboard

Open `/admin` (admins only). Sections:

| Page | Purpose |
|---|---|
| **Overview** | Counts: users, verified students, pending verifications and listings, open reports. |
| **Sign-ups** | Every new account grouped by day (Lagos time), each with face photo, email, WhatsApp, **address**, department, verification method/status, and a **Delete** button. |
| **Verifications** | The review workspace (details below). |
| **Listing reviews** | Approve or reject pending listings; search all listings and delete any. |
| **Orders & disputes** | Escrow orders; release or refund disputed ones (or **refund item only** when a delivery fee was spent). Delivery orders link to their delivery. |
| **Deliveries** | Chowdeck wallet balance (test/live badge), the top-up threshold and amount, the virtual account, **Top up now**, recent top-ups, and rider money (charged vs paid to Chowdeck). Tabs: **Needs attention** (failed, stuck or overdue), On the way, Waiting for seller, Delivered, Cancelled, **Strikes**, and **Webhooks & wallet log** (events not applied, and Chowdeck wallet history matched to our deliveries). Per delivery: refresh from Chowdeck, cancel the rider, change who was at fault. |
| **Withdrawals** | Approve or reject withdrawal requests (if approval is on). |
| **Revenue** | Commission, delivery earnings, featured sales, money held in escrow and wallets. |
| **Users** | Strike badges. Every user with full details (face, email, WhatsApp, address, department, matric, listings, wallet). Search by name, email, WhatsApp or matric. **Suspend, ban, reactivate or delete.** |
| **Reports** | Reports on listings and users. |
| **Settings & fees** | Commission, CampusCycle delivery fee, auto-release days, withdrawal rules, **Chowdeck auto top-up** (on/off, top up when below, amount to send), max photos, contact details. Super admin only. |
| **Audit log** | Permanent record of every admin action. It can't be edited or deleted; a database trigger blocks that. |

### 4.1 Verification workspace (`/admin/verifications`)
Built to process many requests quickly:
- **Stat cards**: waiting, approved today, rejected today, total verified students.
- **Tabs**: Waiting (oldest first, so it's fair), Approved and Rejected (history, newest first).
- **Search** by name, email or matric number.
- **Queue + detail layout**: the queue is on the left (face thumbnail, name, matric, position #, time). The selected request opens on the right. On phones, tapping a request opens it full width, with "← All requests" to go back.
- **Side-by-side comparison**: LASU ID card (front), live photo and face at sign-up. Tap any photo for a **full-screen viewer** with zoom (up to 400%), rotate, and quick switching between the three photos.
- **Student details**: matric (large), WhatsApp (tap to chat), department and status, address, submitted time, account age, email-confirmed badge, and the number of earlier attempts.
- **Duplicate warning**: a red banner if another verified account already uses the same matric number.
- **Checklist**: face on ID = live photo; live photo = sign-up face; name and matric match. Approving without ticking all three is allowed but labelled "Approve anyway".
- **Reject** with one-tap reasons (blurry ID, face mismatch, wrong matric, invalid card, unclear live photo) or a custom reason. The student sees it and can try again.
- **Auto-advance**: after each decision the next student opens automatically.
- Photo links are signed and **expire after 10 minutes**. ID card and live photo are deleted after the decision.

### 4.2 Deleting a user
`Users` or `Sign-ups` → **Delete** → choose or type a reason → **Delete permanently**.
- Removes the account, profile, listings, messages, favourites, notifications, verification requests and private photos.
- **Blocked** when the user has money in their wallet, an open (paid or disputed) order, or a withdrawal in progress. Settle those first, or ban the user instead.
- Admin accounts can't be deleted this way.
- Recorded in the audit log with the user's name, email and the reason.

---

## 5. Notifications

| Channel | When |
|---|---|
| **In-app** (bell icon, `/dashboard/notifications`) | New message on your listing, offers, offer accepted or declined, order paid, delivered or released, dispute, refund, verification approved or rejected, listing approved, rejected or removed, wallet credited, withdrawal sent or failed. |
| **Phone/laptop push** (outside the site) | Everything above **plus every chat reply**, even when CampusCycle is closed. Admins also get pushes for: new sign-up, new verification waiting, listing waiting for approval. |
| **Email** | Account emails: confirmation, password reset. |

### How push works
- It uses standard **Web Push** with VAPID keys. It's free, with no third-party service: each browser's own push service delivers it (Google for Chrome/Android, Apple for Safari/iPhone, Microsoft for Edge, Mozilla for Firefox).
- The user taps **Turn on notifications** (dashboard banner or Settings) → the browser asks permission → the device's subscription is saved in `push_subscriptions`. Each device is enabled separately.
- [public/sw.js](../public/sw.js) (the service worker) shows the notification and opens the right page when tapped. Notifications for the same chat replace each other instead of piling up.
- Server side: `notify()` in [src/lib/audit.ts](../src/lib/audit.ts) saves the in-app notification and schedules a push with Next.js `after()`, so it is sent after the database transaction has committed and never slows the page. Chat replies call `pushLater()` directly. Expired subscriptions (HTTP 404/410) are removed automatically.
- **iPhone:** Apple only allows web push for sites added to the home screen. Safari → Share → **Add to Home Screen** → open CampusCycle from the icon → turn on notifications. [src/app/manifest.ts](../src/app/manifest.ts) and the icons in `public/` make this work.

---

## 6. Money: wallet, escrow and fees

All amounts are stored as whole **kobo** (integers) to avoid rounding errors. Every balance change goes through one function, `moveMoney()` ([src/features/wallet/ledger.ts](../src/features/wallet/ledger.ts)), which writes a `wallet_entries` row and updates `wallets.balance_kobo` in the same transaction. A database `CHECK` stops balances going negative.

**Deposit flow**
1. The user enters an amount → `payments` row (pending) for **exactly that amount** → Paystack checkout shows the same amount.
2. Paystack redirects back **and** calls the webhook `/api/paystack/webhook` (signature verified with HMAC-SHA512).
3. `fulfilDeposit()` re-verifies the transaction with Paystack, checks the amount, locks the row and credits the wallet **exactly once** (whichever of the two arrives first) with amount − Paystack's real `fees`. That credit is saved in `payments.wallet_credit_kobo`.
4. **Safety net**: each time the wallet page opens, `reconcilePendingDeposits()` asks Paystack about the user's pending top-ups from the last 7 days and credits any that succeeded, so a missed webhook or redirect can never leave money uncredited. The Paystack return link uses the address the user paid from, not an env variable.

**Purchase (escrow)**: `placeOrder()` in [src/features/orders/actions.ts](../src/features/orders/actions.ts), used by both Buy now and the cart
1. The transaction PIN is checked first. A wrong PIN means nothing is charged.
2. In one database transaction, the listing row is locked (`SELECT … FOR UPDATE`) and its `quantity` checked, so two buyers can never take the same last piece.
3. The buyer's wallet is debited → `transactions` row (status `paid`, with `quantity`) → `products.quantity` goes down. At 0, the listing becomes `sold` (hidden). The cart is emptied.
4. Meetup: the seller taps "I've sent the package out" → `seller_marked_delivered_at` is set and the auto-release date starts. Delivery: a `deliveries` row is created at payment (one per seller); pickup sets `seller_marked_delivered_at`, and delivery sets `auto_release_at` to 24 hours later.
5. The buyer confirms (only possible after step 4, and for delivery only once delivered) → `releaseOrder()` pays the seller (item − commission − `penalty_kobo`) and records the platform's commission and delivery fee in `commissions`.
6. Dispute → admin chooses release, refund, or refund item only. A refund puts the pieces back in stock (and cancels a booked rider first). Auto-release runs in the scheduled check and when orders pages are opened, only for orders that were sent.

**Chowdeck delivery** ([src/features/delivery/service.ts](../src/features/delivery/service.ts), client [src/lib/chowdeck.ts](../src/lib/chowdeck.ts), pure rules [src/lib/delivery-rules.ts](../src/lib/delivery-rules.ts))
1. Checkout: `quoteRider()` → `POST /relay/delivery/fee`. The server re-quotes when the order is placed and refuses if the price moved (the screen shows the new one).
2. "Request a rider": `bookRider()` claims the delivery (`awaiting_seller`/`failed` → `booking`), re-quotes, checks `GET /relay/wallet/balance`, and calls `POST /relay/delivery` with reference `<delivery id>-<attempt>`, both contacts, item type (from the category), `estimated_order_amount` = item price, a random 4-digit `delivery_pin`, and SMS + WhatsApp notifications. If the wallet is too low, the seller is told to try shortly, admins get a push, and an auto top-up starts.
3. Status: `applyDeliveryStatus()` only ever moves forward (`booked → awaiting_pickup → in_transit → delivered`; or `failed`/`cancelled`). Every webhook and sync is stored in `delivery_events`, deduplicated on reference + status, so Chowdeck's retries do nothing twice.
4. Failure: `defaultFault(pickedUp, riderAssigned)` picks the fault (no rider accepted → none); `recordFault()` saves it as a strike; a re-booking charges `transactions.penalty_kobo` only when `sellerPaysRebook()` (the latest failure was the seller's); a redelivery is paid from the buyer's wallet (`wallet_entries` type `delivery`), refunded if Chowdeck refuses it.
5. Webhook (`/api/chowdeck/webhook`): HMAC-SHA256 of the raw body, compared with `timingSafeEqual` against `x-chowdeck-signature`. Bad signatures get 401 and are **not** stored (only logged). Valid events are stored, answered with 200, and applied in the background with `after()`.
6. Scheduled check (`GET /api/cron/deliveries`, `Authorization: Bearer <CRON_SECRET>`): `sweepDeliveries()` asks Chowdeck about every active delivery, auto-cancels orders with no rider request after 3 days, flags failed deliveries older than 48 hours to admins once, releases due orders, and tops up the Chowdeck wallet if low. Vercel functions don't stay running, so the timer comes from cron-job.org (every 15 minutes).

**Funding the Chowdeck wallet** ([src/features/delivery/topup.ts](../src/features/delivery/topup.ts))
- Chowdeck charges each booking to a prepaid wallet, topped up by bank transfer to the wallet's **virtual account** (shown in Admin → Deliveries). The charge is the quote's `total_amount` (rider price + 2% safety fee on the item value); a booking's `delivery_price` leaves out the safety fee, so `cost_kobo` records `total_price`.
- Cancelling refunds the full charge. Chowdeck answers with status `rejected` and `refund_amount: null`, so the refund is recorded from `total_price`. For a few seconds right after booking Chowdeck auto-confirms it and refuses to cancel ("Vendor is already accepting this order"); the seller is told to try again in a minute.
- **Sandbox:** test keys (`sk_test_`) only work on `https://console-api.chowdeck.com`, which has its own test vendor and a pre-funded test wallet (₦500,000), so test bookings cost nothing real. Its console has Simulate (delivery events), Webhook Logs and up to 3 test webhook URLs. Never send test data to `api.chowdeck.com`.
- `topUpIfLow()` runs after bookings and in the scheduled check. When the balance is below the admin-set **threshold** (default ₦10,000), it sends the admin-set **amount** (default ₦20,000) from the Paystack balance to the virtual account with a Paystack transfer (reference `CC-CDK-…`). The Paystack webhook marks it sent or failed (`chowdeck_top_ups`). An advisory lock and a 6-hour guard stop double top-ups. A super admin can also press **Top up now**.
- **With Paystack test keys no real transfer is possible**, so the top-up is recorded as `skipped` and admins are asked to top up by hand.

**Withdrawal**
1. The user saves a bank account (name confirmed by Paystack) → enters an amount → enters the PIN.
2. The wallet is debited immediately; the `withdrawals` row stores the amount and `fee_kobo` (Paystack transfer fee).
3. Admin approves (or it's automatic if approval is off) → Paystack transfer of **amount − fee**.
4. Failure → the full amount goes back to the wallet automatically.

**Testing withdrawals with Paystack test keys.** Paystack test mode allows only **3 real bank-account lookups per day**, and won't create transfer recipients for real accounts. So while the site runs on `sk_test_` keys, the bank list shows **"Paystack Test Bank (test mode only)"** (code `001`), which accepts any 10-digit number (e.g. `0123456789` → "TEST ACCOUNT 0123456789"). Withdrawals to it are completed as a simulated transfer (`transfer_code = TEST-SIMULATED`) after admin approval. With live keys, this option disappears and every withdrawal is a real Paystack transfer. A test bank account saved earlier is refused in live mode.

---

## 7. Technology stack

All free tiers.

| Layer | Technology | Why |
|---|---|---|
| Framework | **Next.js 16** (App Router, Server Components, Server Actions, Cache Components) | One codebase for pages and back end; fast server rendering |
| Language | **TypeScript** | Type safety end to end |
| UI | **React 19**, **Tailwind CSS 4**, **shadcn/ui** (Radix), lucide icons, sonner toasts | Accessible, mobile-first components |
| Database | **Neon PostgreSQL** (serverless) | Relational data, constraints, full-text search |
| ORM | **Drizzle ORM** + drizzle-kit migrations | Typed SQL, versioned migrations |
| Auth | **Better Auth** | Email/password, email confirmation, sessions, bans |
| Images | **Cloudinary** | Public listing photos; **private** (authenticated) verification photos |
| Payments | **Paystack** (test mode) | Nigerian cards, bank, USSD, transfers |
| Email | Nodemailer + Gmail SMTP | Confirmation and password-reset emails |
| Push | **web-push** + Service Worker + Web App Manifest | Notifications outside the site |
| Validation | **Zod 4** | Same rules in forms and on the server |
| Hosting | **Vercel** | Automatic deploys from GitHub `master` |

---

## 8. Architecture

```
Browser (phone/laptop)
  │  HTML/RSC stream, Server Action calls, push subscription
  ▼
Vercel — Next.js app
  ├─ proxy.ts ............ fast cookie check for /dashboard, /sell, /admin, /checkout
  ├─ Server Components ... read data, render pages
  ├─ Server Actions ...... every change (validated with Zod, guarded by role)
  ├─ /api/auth/* ......... Better Auth
  ├─ /api/paystack/webhook  payment and transfer events
  └─ after() ............. push notifications after the response
        │                 │                │                 │
        ▼                 ▼                ▼                 ▼
   Neon Postgres     Cloudinary        Paystack     Browser push services
```

Key principles:
- **The server is the source of truth.** Every Server Action re-checks the session and role (`guardAction("user" | "verified-student" | "admin" | "super-admin")`) and validates input with Zod. The proxy is only a fast first filter.
- **Transactions** for anything touching money or several tables. **Row locks** where two people could race (buying the same item, crediting a deposit).
- **Caching**: public listing pages use `"use cache"` with the `listings` tag. Any change that affects what buyers see calls `updateTag("listings")`.
- **Audit**: admin actions are written with `writeAudit()` in the same transaction.

---

## 9. Code organisation

```
src/
  app/                     Routes (App Router)
    (public)/              Home, marketplace, listing pages, about, safety, terms…
    (auth)/                login, register, verify-email, forgot/reset password
    (dashboard)/           dashboard, sell, checkout (signed-in users)
      dashboard/settings/  address-form.tsx, password, notifications, deletion
      dashboard/profile/   profile + verification-form.tsx (ID card + live photo)
    admin/                 admin dashboard
      verifications/       page.tsx (queue + detail), photo-viewer.tsx, decision-bar.tsx
      users/               full user list + delete
      signups/             sign-ups by date
      delete-user-button.tsx, delete-listing-button.tsx, review-actions.tsx …
    api/auth/[...all]      Better Auth handler
    api/paystack/webhook   Paystack events (incl. Chowdeck top-up transfers)
    api/chowdeck/webhook   Chowdeck delivery events (signed, stored, applied in the background)
    api/cron/deliveries    Scheduled delivery check (cron-job.org, Bearer CRON_SECRET)
    admin/deliveries/      Chowdeck wallet, deliveries, strikes, webhook log
    manifest.ts            Web App Manifest (home-screen install, iPhone push)
  components/
    forms/face-capture.tsx Camera capture (phone camera / webcam; liveOnly mode)
    shared/push-toggle.tsx "Turn on notifications" (card + banner)
    listings/, layout/, home/, ui/ …
  features/                Server logic per area: actions.ts (mutations), queries.ts (reads), schemas.ts (Zod)
    delivery/              service.ts (quote, book, status, faults, sweep), topup.ts, actions.ts, queries.ts
    auth/  listings/  orders/  wallet/  messaging/ (incl. push-actions.ts)  profile/  admin/  settings/ …
  lib/
    fees.ts                ALL fee maths (deposit, withdrawal, order)
    policy.ts              Public wording of the rules
    push.ts                Send web push (server)
    push-public.ts         VAPID public key
    audit.ts               writeAudit(), notify(), pushLater(), pushAdminsLater() (admin alerts: saved as notifications + pushed)
    cloudinary.ts          Uploads, signed private URLs, deletes
    paystack.ts            Paystack API client
    chowdeck.ts            Chowdeck Relay API client + webhook check
    delivery-rules.ts      Pure delivery rules (status mapping, phone format, signature, deadlines)
    session.ts             getCurrentUser(), guardAction(), requireAdmin()
  db/schema/               Drizzle tables, one file per area
public/
  sw.js                    Service worker for push
  icon-192.png, icon-512.png, apple-touch-icon.png
drizzle/                   SQL migrations 0000 → 0011
scripts/seed.ts            Reference data (LASU, categories, Ojo locations, featured packages)
scripts/chowdeck-quote.ts  Try the Chowdeck API: wallet, virtual account, one quote (npm run chowdeck:quote)
tests/unit/fees.test.ts    Fee calculation tests
tests/unit/delivery.test.ts Delivery rules tests
```

---

## 10. Database

35 tables in Neon PostgreSQL, grouped by area:

| Area | Tables |
|---|---|
| Auth (Better Auth) | `user`, `session`, `account`, `verification`, `rate_limit` |
| Accounts | `universities`, `campus_locations`, `profiles`, `student_verifications` |
| Listings | `categories`, `products`, `product_images`, `favourites`, `cart_items` |
| Messaging | `conversations`, `messages`, `blocks`, `notifications`, `push_subscriptions` |
| Moderation | `reports`, `admin_audit_logs`, `platform_settings`, `app_rate_limits` |
| Payments | `transactions` (escrow orders), `payments`, `commissions`, `featured_packages`, `featured_listings` |
| Wallet | `wallets`, `wallet_entries` (ledger), `withdrawals`, `transaction_pins` |
| Delivery | `deliveries` (one Chowdeck booking per seller per order group), `delivery_events` (every webhook and sync, deduplicated), `chowdeck_top_ups` |

Important columns added recently:

| Table.column | Meaning |
|---|---|
| `profiles.address` | Delivery address; required at sign-up, editable in Settings |
| `profiles.whatsapp_number` | WhatsApp number from sign-up (admins only) |
| `profiles.signup_selfie_public_id` | Private Cloudinary id of the face taken at sign-up |
| `student_verifications.selfie_public_id` | Private id of the live photo (deleted after review) |
| `withdrawals.fee_kobo` | Paystack transfer fee taken from the withdrawal |
| `push_subscriptions.*` | One row per device with notifications on (`endpoint`, `p256dh`, `auth`) |
| `products.quantity` | Pieces still available (0–999); 0 = sold out |
| `transactions.quantity` | Pieces bought in the order (item amount = unit price × quantity) |
| `transactions.seller_marked_delivered_at` | When the seller tapped "I've sent the package out"; the buyer can confirm only after this |
| `cart_items.*` | A buyer's cart: (`user_id`, `product_id`) → `quantity` |
| `profiles.delivery_area`, `address_lat`, `address_lng` | Area/street Chowdeck can find, plus optional GPS point; `profiles.address` is now the rider directions |
| `transactions.delivery_id` | The delivery this order travels on (`delivery_method = chowdeck_relay`) |
| `transactions.penalty_kobo` | Re-booking cost taken from the seller's payout |
| `deliveries.*` | Status, attempt, reference, Chowdeck id, tracking URL, PIN, pickup/drop-off, charged vs Chowdeck cost, refunds, penalties, fault, timestamps |
| `platform_settings.chowdeck_*` | Auto top-up on/off, threshold, amount, saved Paystack recipient |
| `transaction_pins.*` | `pin_hash` (salted scrypt, never the PIN), `failed_attempts`, `locked_until`, `reset_code_hash` (SHA-256 of the emailed link token), `reset_expires_at` |

Database-level protections: `CHECK` constraints (prices, non-negative balances, photo positions), unique matric number, one pending verification per user, generated full-text search column, an append-only trigger on `admin_audit_logs`, and foreign keys that keep money records (`RESTRICT`).

---

## 11. Security and privacy

- **Passwords** are hashed by Better Auth. Sessions use HTTP-only cookies. Suspended or banned users are signed out everywhere.
- **Authorisation** is checked inside every Server Action and admin page, not just in the proxy.
- **Input validation** with Zod on the server for every form and action.
- **Rate limits** on sign-up, login, uploads, chat, orders, deposits, withdrawals and listing creation.
- **Private documents**: ID cards, live photos and sign-up faces are Cloudinary *authenticated* assets. They're viewable only through signed links that expire in 10 minutes and are shown only to admins. ID card and live photo are deleted after review.
- **Payments**: the webhook signature is verified, amounts are re-verified with Paystack, and wallets are credited once (row lock + `fulfilled_at`).
- **Transaction PIN** before every payment and withdrawal. It's stored as a salted scrypt hash, locks after 5 wrong tries, and can only be reset through a one-time emailed link.
- **Secrets** stay in environment variables, never in code. Only `NEXT_PUBLIC_*` values (Cloudinary cloud name, Paystack public key, VAPID public key) reach the browser.
- **Audit log** of all admin actions, protected from edits by a database trigger.
- **Privacy**: WhatsApp numbers, addresses and matric numbers are never shown publicly. Addresses are shared only with the seller of an order the buyer chose delivery for.

---

## 12. Configuration (environment variables)

Set these in `.env.local` (local) and in Vercel → Project → Settings → Environment Variables (live). Mark secrets as **Sensitive** on Vercel.

| Variable | Secret? | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | no | Public URL, used in emails and Paystack callbacks |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | yes | Neon connection strings |
| `BETTER_AUTH_SECRET` | yes | Signs sessions |
| `BETTER_AUTH_URL` | no | Same as the site URL |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | password yes | Sending emails (Gmail app password) |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | no | Cloudinary cloud name (has a built-in fallback) |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | secret yes | Uploads and signed URLs |
| `PAYSTACK_SECRET_KEY` | yes | Paystack server API + webhook signature |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | no | Paystack public key |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | no | Web push public key (has a built-in fallback) |
| `VAPID_PRIVATE_KEY` | **yes** | Web push private key. **Without it, push is silently off.** |
| `VAPID_SUBJECT` | no | Optional `mailto:` contact for push services |
| `CHOWDECK_API_KEY` | **yes** | The only Chowdeck setting. `sk_test_…` uses the sandbox (`console-api.chowdeck.com`), `sk_live_…` the live API (`api.chowdeck.com`). It also verifies webhooks: Chowdeck's "Signing Secret" is the same value. Without it, delivery checkout is off. |
| `CHOWDECK_API_BASE` | no | Leave empty. Only for pointing tests at a stand-in API. |
| `CRON_SECRET` | **yes** | Long random string; the scheduled check must send `Authorization: Bearer <CRON_SECRET>` |

Generate a new VAPID pair with `npx web-push generate-vapid-keys`. If you change the pair, every device has to turn notifications on again.

---

## 13. Running locally

Requirements: Node.js 20.9+, npm, a Neon database.

```bash
npm install
cp .env.example .env.local     # fill in the values
npm run db:migrate             # create/upgrade tables
npm run db:seed                # LASU, categories, Ojo campus spots, featured packages
npm run dev                    # http://localhost:3000
npm run admin:promote -- you@example.com   # make your confirmed account super admin
```

Without SMTP settings, confirmation links are printed in the terminal instead of emailed.

## 14. Deploying

1. Push to GitHub `master` → Vercel builds and deploys automatically.
2. **Before** deploying code that needs new columns or tables, run `npm run db:migrate` locally against the production database.
3. After adding or changing environment variables on Vercel, **redeploy**.
4. Paystack webhook URL: `https://<domain>/api/paystack/webhook`.
5. Chowdeck webhook URL (Chowdeck dashboard): `https://<domain>/api/chowdeck/webhook`. For local testing use a tunnel (e.g. ngrok) to `localhost:3000`.
6. Scheduled check: on cron-job.org, create a job every 15 minutes that calls `GET https://<domain>/api/cron/deliveries` with the header `Authorization: Bearer <CRON_SECRET>`.

### Background work on Vercel (required)

**Why this matters.** Vercel runs the app as serverless functions: each one starts for a request and stops when it has answered. There is no process running in between, so in-process schedulers and job queues (`node-cron`, `setInterval`, BullMQ) cannot work, and Vercel's own cron runs only once a day on the free plan. The Chowdeck delivery flow needs two triggers from **outside** the app. Both are deployment setup, not code.

| | Chowdeck webhook | Scheduled check |
|---|---|---|
| Who calls | Chowdeck, when a delivery changes | cron-job.org (free), every 15 minutes |
| Request | `POST https://<domain>/api/chowdeck/webhook` | `GET https://<domain>/api/cron/deliveries` with header `Authorization: Bearer <CRON_SECRET>` |
| Code | [src/app/api/chowdeck/webhook/route.ts](../src/app/api/chowdeck/webhook/route.ts) → `storeWebhookEvent`, `processWebhookEvent` | [src/app/api/cron/deliveries/route.ts](../src/app/api/cron/deliveries/route.ts) → `sweepDeliveries()` |
| Logic | [src/features/delivery/service.ts](../src/features/delivery/service.ts) | same file, plus `releaseDueOrders()` in [src/features/orders/service.ts](../src/features/orders/service.ts) and `topUpIfLow()` in [src/features/delivery/topup.ts](../src/features/delivery/topup.ts) |
| Security | HMAC-SHA256 of the raw body in `x-chowdeck-signature`, key `CHOWDECK_API_KEY` (Chowdeck's Signing Secret is the same value); bad signatures get 401 and aren't stored | `CRON_SECRET`, compared in constant time; anything else gets 401 |
| Set up in | Chowdeck dashboard → Settings → Developers → webhook URL | cron-job.org → new job, every 15 minutes, add the header |

**What the scheduled check does:** refreshes active deliveries that haven't been checked for 10 minutes (catches missed webhooks), auto-cancels and refunds orders whose seller didn't request a rider within 3 days (seller strike), flags failed deliveries older than 48 hours to admins once, releases payments that are due (24 hours after delivery), and tops up the Chowdeck wallet if it's below the admin-set threshold. One failing delivery doesn't stop the rest.

**Fallbacks (backups only):** opening the Orders page refreshes up to 3 of that user's active deliveries and releases their due payments, and Admin → Deliveries → "Refresh from Chowdeck" refreshes one delivery. Without the scheduled check, auto-cancels, failed-delivery alerts and automatic top-ups never happen, and payouts wait until someone opens their orders. Without the webhook, statuses update within about 15–25 minutes instead of seconds.

**What Chowdeck actually sends (checked in the sandbox, 25 Dec 2026):**
- **Signing:** the console's Signing Secret is the same value as the API key, so the app verifies webhooks with `CHOWDECK_API_KEY` (no separate secret). Real webhooks verified and returned 200. Live mode is unconfirmed: on the first live deliveries, check the live console's Signing Secret matches the live key and that its Webhook Logs show 200s.
- **Rider accepted or not:** every payload carries the order's `timeline`; a `DRIVER_ACCEPTED_ORDER` step means a rider accepted. A rejection without it (the `rejected` scenario) is "no rider found": nobody's fault, free re-booking. With it (`cancelled_after_acceptance`) it's the seller's fault.
- **Events for a full delivery, in order:** `ORDER_CREATED` (with status `abandoned`, meaning booked but not yet confirmed; it maps to *requested*), `ORDER_ASSIGNED` (`preparing`, carries the rider's name and phone), `ORDER_AWAITING_PICKUP`, `ORDER_PICKED_UP` (`in_transit`), `ORDER_ARRIVED_AT_CUSTOMER_LOCATION` (`arrived`), `ORDER_COMPLETE` (`success`). A rejection or a cancel sends `ORDER_REJECTED` (`rejected`), also after our own cancel; a delivery we already cancelled stays cancelled.
- **Sandbox quirks:** simulated events carry a placeholder `tracking_url` (`console.chowdeck.com/track/sample`); we keep the link from the booking. When a URL is added, Chowdeck sends an unsigned reachability ping, which gets 401; that's expected.
- **One active delivery per trip:** Chowdeck refuses a booking with "Possible duplicate order detected" while another active delivery has the same pickup, drop-off and phone numbers (different notes, PIN or item type don't help). The seller is told to request again once the first one is delivered. This is different from "Please send unique reference", which means our own reference was already booked and is recovered automatically.
- **Testing webhooks locally:** run `ngrok http 3000`, add `https://<ngrok-domain>/api/chowdeck/webhook` under the console's Test Webhook URLs, book a delivery in the app, then use the console's **Simulate** tab (one event at a time, or a scenario: full delivery, rejected, cancelled after acceptance). The console's Webhook Logs show each delivery's response code; Admin → Deliveries → **Webhooks & wallet log** shows what we stored.

**Deploy-day checklist**
1. Set `CRON_SECRET` (long random string) and `CHOWDECK_API_KEY` on Vercel, then redeploy. Switching from test to live is just swapping the key.
2. Use the **public production domain** for both URLs. Preview deployments are behind Vercel's login when Deployment Protection is on, so outside callers get blocked.
3. Chowdeck dashboard → webhook URL `https://<domain>/api/chowdeck/webhook`.
4. cron-job.org → job every 15 minutes → `GET https://<domain>/api/cron/deliveries` → header `Authorization: Bearer <CRON_SECRET>`. The route allows up to 60 seconds (`maxDuration`); a normal run takes a few seconds. If the job's own request timeout is shorter, raise it in the job settings.
5. Check: the URL with the header answers `{"ok":true,"synced":…}`; without it, `401`. cron-job.org's job history shows each run's status.

**When changing code:** new periodic work goes into `sweepDeliveries()` or a new `/api/cron/*` route guarded by `CRON_SECRET`, never an in-process timer or queue. Work after a response uses `after()` from `next/server`. Route handlers can't call `updateTag`; use `revalidateTag(tag, "max")` there.

## 15. Database migrations

| # | File | What it does |
|---|---|---|
| 0000 | initial_schema | All core tables |
| 0001 | audit_log_immutable | Append-only trigger on the audit log |
| 0002 | listing_engagement | View counts, favourites |
| 0003 | chowdeck_delivery | Delivery fields |
| 0004 | escrow_wallet | Wallets, ledger, escrow transactions |
| 0005 | payment_wallet_credit | Deposit credit amount |
| 0006 | featured_wallet | Featured listings paid from the wallet |
| 0007 | student_verification_methods | WhatsApp, sign-up face, verification selfie |
| 0008 | address_and_withdrawal_fee | `profiles.address`, `withdrawals.fee_kobo`, other campuses turned off |
| 0009 | push_subscriptions | Web push devices |
| 0010 | quantity_cart_pin | `products.quantity`, `transactions.quantity`, `cart_items`, `transaction_pins` |
| 0011 | chowdeck_relay | `deliveries`, `delivery_events`, `chowdeck_top_ups`; delivery method `chowdeck_relay`; profile delivery area + GPS; `transactions.delivery_id` and `penalty_kobo`; auto top-up settings |

To change the schema: edit `src/db/schema/*` → `npx drizzle-kit generate --name <what>` → review the SQL → `npx drizzle-kit migrate`.

## 16. Testing

- `npm run typecheck`, `npm run lint` and `npm run build` must pass before pushing.
- `npm test`: unit tests for the fee maths and the delivery rules (status mapping, phone format, webhook signature, error wording).
- Fault-rule run (25 Dec 2026, all passed): stand-in lifecycle 131 checks (new: no-rider rejection → nobody's fault, seller told, free re-booking with nothing off the payout; rejection after an `ORDER_ASSIGNED` webhook or a timeline showing `DRIVER_ACCEPTED_ORDER` → seller's fault); real sandbox suite 43; real signed webhooks through ngrok, verified with `CHOWDECK_API_KEY` alone: `rejected` scenario → nobody's fault + free re-booking, then `cancelled_after_acceptance` → seller's fault (11 checks); races 6, address form 19, admin alerts 9.
- Sandbox webhook run (25 Dec 2026, through an ngrok tunnel with real signed webhooks): full delivery event by event (every event applied, buyer and seller notified at each step, buyer confirmed and seller paid); `rejected` and `cancelled_after_acceptance` scenarios mark the delivery failed; a second booking for the same trip gets the clear message and books once the first is over, then completes via webhooks; a seller cancel stays cancelled when Chowdeck's `ORDER_REJECTED` arrives afterwards. Then the real sandbox suite (44), stand-in lifecycle (123), races (6), address form (19) and admin alerts (9) all passed again.
- Sandbox re-run (25 Dec 2026, all passed): against the real Chowdeck sandbox (`console-api.chowdeck.com`), 43 checks: quotes, order and delivery records, permissions, cart, plus a real booking (saved reference, Chowdeck id and tracking link; recorded cost equals what the test wallet paid; PIN reached Chowdeck; tracking link on both orders pages; no second rider on a repeat tap), the scheduled check reading Chowdeck's real status, and the seller cancelling (rider cancelled at Chowdeck, full refund recorded and returned to the test wallet, buyer refunded). Stand-in API (now answering like the sandbox) 123, races 6, address form 19, admin alerts 9.
- Delivery end-to-end run (Dec 2026, local Postgres + production build, all passed): against the real Chowdeck sandbox: quotes, stale price, PIN, order/delivery records, permissions, night booking, cart sharing one rider (29 checks); against a stand-in Chowdeck API: booking payload, PIN only for the buyer, signatures, duplicate and out-of-order webhooks, scheduled sync and release, seller cancel before/after booking, failed before pickup with re-booking penalty, fault change by admin, failed after pickup with redelivery, refund item only, 3-day auto-cancel, strikes, duplicate-booking recovery, price rise absorbed, admin pages, auto top-up (122 checks); races: 5 parallel rider requests → 1 booking, parallel duplicate webhooks → applied once (6 checks); migration 0011 on a database with old orders (8 checks). Settings → Delivery address form submitted as the browser does: save with GPS, pre-fill on Settings and checkout, clearing, validation, broken or missing coordinates never saved, long and HTML text, logged-out refused, orders use the saved address (19 checks). Admin alerts saved for every admin and nobody else, shown on Notifications and in the unread badge (9 checks).
- `npm run chowdeck:quote -- "<from>" "<to>"`: one real call each to the Chowdeck wallet, virtual account and fee quote.
- End-to-end checks were run with Playwright (Microsoft Edge) against the dev server for: sign-up with address and face, address update, ID-card-only verification form, buyer delivery choice with pre-filled address, admin verification workspace (phone + desktop, photo viewer, approve), admin user delete, manifest and service worker, and a real push subscription accepted by the push service (HTTP 201).
- Cart / quantity / PIN / sent-received / withdrawal run (all passed): listing shows stock; quantity picker; add to cart and badge count; cart total; weak PIN refused; PIN saved only as a hash; wrong PIN refused with no money moved; cart creates one order per item; stock goes down and sold-out items are hidden; buyer can't confirm before "sent"; seller marks sent; buyer confirms and seller is paid; Buy now with quantity 3; seller restocks by editing the quantity; refund restores stock; test-bank withdrawal with PIN and admin approval; PIN change; reset by email link (bad link refused, link works once).
- Desktop marketplace filter: on a 1366×768 laptop the filter panel stays pinned under the header while 1,500px of listings scroll.
- Paystack test card: `4084 0840 8408 4081`, expiry `12/30`, CVV `408`, PIN `0000`, OTP `123456`.

## 17. Maintenance tasks

| Task | Where |
|---|---|
| Approve students | Admin → Verifications |
| Approve listings | Admin → Listing reviews |
| Remove a user | Admin → Users → Delete (or Ban if they have money/open orders) |
| Change commission / delivery fee | Admin → Settings & fees (super admin) |
| Chowdeck wallet, failed deliveries, strikes | Admin → Deliveries |
| Change Chowdeck top-up threshold or amount | Admin → Settings & fees → Chowdeck auto top-up |
| Add a meet-up spot | `campus_locations` table (Neon console or `npm run db:studio`) |
| Check money | Admin → Revenue |
| Investigate an action | Admin → Audit log |
| Go live with real payments | Replace Paystack test keys with live keys after Paystack verifies the business |

## 18. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| No confirmation email on the live site | `SMTP_USER` / `SMTP_PASSWORD` missing on Vercel → add and redeploy |
| Listing photos broken | Cloudinary keys missing on Vercel |
| "Payments aren't set up yet" | Paystack keys missing on Vercel |
| Phone notifications never arrive | `VAPID_PRIVATE_KEY` missing on Vercel; the user hasn't tapped "Turn on"; notifications blocked in browser settings; on iPhone the site isn't opened from the home screen |
| "Turn on notifications" does nothing in a private/incognito window | Browsers don't support push in private mode; use a normal window |
| Can't delete a user | They have a wallet balance, an open order or a pending withdrawal; settle it or ban instead |
| "Delivery Status Notification (Failure)" emails in the admin Gmail | An email was sent to an address that doesn't exist. Test addresses (`@example.com`, `.test`, `.invalid`) are now skipped automatically by `sendEmail()` in `src/lib/email.ts`. |
| Top-up successful on Paystack but wallet balance unchanged | Webhook missing/wrong in Paystack settings, or the return link went to the wrong site. Opening the Wallet page now re-checks pending top-ups with Paystack and credits them. |
| Withdrawal can't save a bank account in test mode ("daily limit of 3 live bank resolves") | Paystack test-mode limit. Choose **Paystack Test Bank (test mode only)** with any 10-digit number. |
| Withdrawal requested but not sent | "Require approval" is on: approve it in Admin → Withdrawals |
| "Too many wrong PINs" | Wait 30 minutes, or Settings → Transaction PIN → Forgot PIN? Reset by email |
| Buyer can't see "I've received it" | The seller hasn't tapped "I've sent the package out" yet; that's intentional |
| "Chowdeck riders work 8am to 9pm…" when requesting a rider | Outside Chowdeck's rider hours; request again in the morning |
| "Couldn't book a rider right now" | Chowdeck wallet too low: check Admin → Deliveries, top up the virtual account (test keys can't auto top-up) |
| "Chowdeck is still confirming the booking" when cancelling | Cancelled within seconds of booking; try again in a minute |
| "Chowdeck already has a delivery on the way between these same addresses…" | Another active delivery has the same pickup, drop-off and phones (e.g. the same buyer's earlier order); request again once it's delivered |
| Live webhooks rejected (Vercel logs show "Chowdeck webhook rejected: bad signature" with `hasSignature: true`; console Webhook Logs show 401) | Only checked in the sandbox: there the Signing Secret equals the API key. If the live console shows a different Signing Secret, the app needs a separate secret again (a small change in `isValidWebhook`, `src/lib/chowdeck.ts`). Until then the scheduled check still keeps deliveries moving. |
| Every Chowdeck call fails with a test key | Test keys only work on the sandbox host `console-api.chowdeck.com`; check `CHOWDECK_API_BASE` isn't set to the live host |
| Delivery checkout says the area can't be found | Chowdeck can't place it on a map: use a street or area, or "Use my current location" |
| Delivery status never changes | Chowdeck webhook URL not set or wrong secret (Admin → Deliveries → Webhooks & wallet log); the cron-job.org check also catches it |
| Build error about `new Date()` in a component | Cache Components rule: move it into a `"use cache"` function or behind Suspense |

## 19. Change history

| Date | Change |
|---|---|
| Dec 2026 | One Chowdeck setting: `CHOWDECK_API_KEY` (it also verifies webhooks; `CHOWDECK_WEBHOOK_SECRET` and `CHOWDECK_MERCHANT_REFERENCE` removed). New fault rule: a booking Chowdeck rejects before any rider accepts is nobody's fault (no strike, free re-booking paid by CampusCycle); a re-booking costs the seller only when the latest failure was theirs. |
| Dec 2026 | Chowdeck webhooks verified in the sandbox (signing secret = API key; event list documented). Fixed: "Possible duplicate order detected" (same trip already active) was treated as a reference retry and showed "Order not found"; the seller now gets a clear message. |
| Dec 2026 | Chowdeck sandbox: test keys now go to `console-api.chowdeck.com` automatically (they were wrongly sent to the live host); rider hours read the sandbox's flat and overnight format; booking cost and cancel refunds recorded from `total_price` (including the safety fee); friendly message when cancelling right after booking. |
| Dec 2026 | Chowdeck Relay delivery: live quotes at checkout, seller "Request a rider", tracking link and buyer-only PIN, signed webhook + scheduled check, 24-hour release after delivery, seller-only cancel until pickup, failed-delivery faults with cost-only penalties and strikes, buyer redelivery, Chowdeck wallet auto top-up from Paystack (admin-set threshold and amount), Admin → Deliveries, rider-hours check before booking, campus town added to typed areas. The old flow (seller books the rider in the Chowdeck app and is refunded) is removed. |
| Dec 2026 | Quantity per listing (price × quantity, stock tracking, restock by editing); cart with one-step payment; 4-digit transaction PIN (hashed, lockout, email-link reset) for payments and withdrawals; seller "I've sent the package out" before buyer "I've received it"; withdrawals testable in Paystack test mode (test bank 001); desktop marketplace filter stays pinned while listings scroll. |
| Dec 2026 | Wallet page credits any successful top-up the webhook missed; Paystack return link follows the real site address. |
| Dec 2026 | Wallet and Orders added to the header and phone menus. Top-ups charge exactly the typed amount, with Paystack's real fee deducted; no fee figures shown in advance. |
| Dec 2026 | Ojo campus only; address required at sign-up and editable in Settings; buyer chooses delivery or meetup on every listing with the saved address pre-filled; deposits and withdrawals charge only Paystack's fee; listing approval always required; verification reduced to ID card + live photo; redesigned admin verification workspace; full user details and delete in admin; phone/laptop push notifications (incl. chat replies and admin alerts); home-screen install (manifest + icons). |
| Dec 2026 | Admin can delete any listing; sample listings; Cloudinary cloud-name fallback. |
| Dec 2026 | Face photo + WhatsApp at sign-up; admin Sign-ups page by date. |
| Dec 2026 | Visual upgrade with mobile-first animations. |
| Nov–Dec 2026 | Core marketplace: accounts, verification, listings, search, chat and offers, escrow wallet, Paystack, admin dashboard. |
