# CampusCycle — Product Requirements Document (PRD)

> **Tagline:** Give useful things a second life.
> **Version:** 1.0 (Phase 1 — Planning) · **Status:** Draft for review
> **Primary market:** Lagos State University (LASU), Ojo, Lagos, Nigeria · **Currency:** Nigerian Naira (₦)

---

## 1. Summary

CampusCycle is a web marketplace where LASU students buy and sell new and fairly used items — laptops, phones, textbooks, clothing, hostel appliances, furniture and more — within their own university community. It replaces the scattered, unsafe and unsearchable mix of WhatsApp groups, notice boards and word of mouth that students use today with a single, searchable, moderated platform that has verified student identities, in‑app messaging and clear safety guidance.

The MVP focuses on **listing, discovery, communication and moderation**. Buyers and sellers meet in person to complete deals. The platform earns revenue first from **paid featured listings** (verified with Paystack). Marketplace payment processing (commission on sales, escrow, seller payouts) is designed in the data model but **switched off** until the business has the right payment-provider approval (see §9).

## 2. Problem Statement

1. **Fragmentation.** Second‑hand trading at LASU happens in many WhatsApp groups and Telegram channels. Listings disappear in the chat feed within hours, and nothing can be searched or filtered.
2. **Trust and safety.** Anyone can join a group and post. There is no identity check, no reporting system and no record of who sold what. Students face scams (payment before delivery, fake items).
3. **Waste and cost.** Graduating and relocating students throw away or abandon usable items, while incoming students pay full price for the same things.
4. **No seller tools.** Students who sell regularly cannot manage stock, mark items sold, or see buyer interest.

> Note for the project report: these are the motivating observations. If you want to state them as findings, back them with a small survey or interviews you run yourself. Do not cite survey numbers you have not collected.

## 3. Goals and Non‑Goals

### Goals (MVP)
- G1. Any LASU student can create an account, verify they are a student, and list an item in under 5 minutes.
- G2. Buyers can find items with search, category, price and condition filters on mobile.
- G3. Buyers and sellers can talk inside the platform without exposing phone numbers.
- G4. Administrators can moderate listings and users, and every admin action is logged.
- G5. Sellers can pay to feature a listing, with payment verified server‑side through Paystack.
- G6. The system is secure by default: server‑side authorisation on every data access, database constraints as a second line of defence, server‑side validation, no secrets in the browser.

### Non‑Goals (MVP)
- ~~Holding buyer funds, escrow or paying out sellers.~~ Added after the MVP (wallet + escrow, Dec 2026).
- ~~Delivery/logistics.~~ Added after the MVP (Chowdeck Relay delivery, Dec 2026; see the software documentation §2.5).
- Native mobile apps (the web app is mobile‑first and installable as a PWA later).
- Multiple universities live at launch (the data model supports it; only LASU is enabled).

## 4. Users and Personas

| Persona | Description | Key needs |
|---|---|---|
| **Buyer (student)** | Fresher or returning student looking for affordable items. Mostly on a phone with limited data. | Fast search, clear photos and prices, safe way to contact seller, confidence the seller is a real student. |
| **Seller (student)** | Graduating student clearing a room, or a student who resells regularly. | Quick listing flow, manage listings, receive enquiries, promote items. |
| **Visitor (guest)** | Not logged in. | Browse and search freely; must sign in to contact, favourite or sell. |
| **Administrator** | Platform operator (you, and trusted helpers later). | Approve/reject listings, handle reports, verify students, suspend users, see revenue and analytics. |
| **Super administrator** | Owner account. | Everything an admin can do, plus grant/revoke admin roles and change platform settings. |

## 5. Functional Requirements

Priority: **M** = Must (MVP), **S** = Should (MVP if time allows), **C** = Could (post‑MVP).

### 5.1 Authentication and Accounts
| ID | Requirement | P |
|---|---|---|
| FR‑A1 | Register with full name, email, password, university (LASU pre‑selected), student status, optional phone and department. | M |
| FR‑A2 | Email verification before the user can list, message or favourite. | M |
| FR‑A3 | Log in, log out, persistent secure session (HTTP‑only cookies). | M |
| FR‑A4 | Forgot password / reset password via email link. | M |
| FR‑A5 | Change password while logged in (requires current session). | M |
| FR‑A6 | Edit profile: avatar, name, phone, department, WhatsApp opt‑in. | M |
| FR‑A7 | Student verification by **matric number + document photo**: the student enters their matric number (unique — one account per matric number) and uploads a photo of their LASU ID card, course registration form or school fees receipt to private storage. An admin reviews and approves/rejects with a reason. (LASU student emails are long and many students don't know theirs, so email‑domain verification is not required. If someone happens to register with a configured university domain, they are auto‑verified as a bonus.) | M |
| FR‑A8 | Users can never change their own role or verification status. | M |
| FR‑A9 | Account deletion request (processed by admin; data retention per privacy policy). | S |

### 5.2 Listings (Selling)
| ID | Requirement | P |
|---|---|---|
| FR‑L1 | Create a listing: title, description, price (₦, whole naira), category, condition (Brand New, Like New, Fairly Used, Used), campus location, negotiable flag, contact preference (in‑app only / in‑app + WhatsApp). | M |
| FR‑L2 | Upload 1–6 images (JPEG/PNG/WebP, ≤ 5 MB each before compression). Validated on client **and** server. | M |
| FR‑L3 | Preview before submitting. | M |
| FR‑L4 | On submit, listing goes to `pending` if approval is required (admin setting), otherwise straight to `active`. | M |
| FR‑L5 | Seller can edit, pause, resume, mark as sold and delete own listings. Editing a material field (title, price, images, description) of an active listing re‑queues it when approval is on. | M |
| FR‑L6 | Seller sees listing status and rejection reason. | M |
| FR‑L7 | Only verified students can publish listings. Unverified users can save drafts. | M |
| FR‑L8 | Prohibited items policy (weapons, drugs, alcohol, exam questions/answers, counterfeit documents, live animals, etc.) shown at listing time. | M |

### 5.3 Discovery (Buying)
| ID | Requirement | P |
|---|---|---|
| FR‑D1 | Homepage: hero, search, categories, recently listed, featured (labelled "Sponsored"), how it works, safety, CTA, footer. | M |
| FR‑D2 | Marketplace page: grid, keyword search, filter by category, price range, condition; sort by newest, price low→high, high→low; paginated. Filters live in the URL so results are shareable. | M |
| FR‑D3 | Product card: image, title, price, condition, location, date listed, seller name + verified badge, favourite button. | M |
| FR‑D4 | Product details page at `/listings/[id]-[slug]`: gallery, details, seller card, contact, make offer, report, related items. | M |
| FR‑D5 | Users cannot contact, offer on, or favourite their own listing (enforced in UI and database). | M |
| FR‑D6 | Category pages at `/categories/[slug]`. | S |
| FR‑D7 | Public seller profile with their active listings. | S |

### 5.4 Messaging and Notifications
| ID | Requirement | P |
|---|---|---|
| FR‑M1 | Buyer starts a conversation from a listing; one conversation per (listing, buyer). | M |
| FR‑M2 | Real‑time messages with timestamps, read receipts (unread counts) and the listing shown as context. | M |
| FR‑M3 | "Make an offer" sends a structured offer message (amount) that the seller can accept or decline. | M |
| FR‑M4 | Block a user (no new messages either way). Report a user or listing with a reason. | M |
| FR‑M5 | Optional WhatsApp button, shown only if the seller turned it on for that listing and only to logged‑in verified users. | S |
| FR‑M6 | In‑app notifications: new message, listing approved/rejected, offer accepted/declined, payment confirmed, verification result. | M |
| FR‑M7 | Email notifications for important events (approval, verification), with user preferences. | C |

### 5.5 Student Dashboard
| ID | Requirement | P |
|---|---|---|
| FR‑S1 | Overview: active listings, sold items, favourites, unread messages, recent activity. | M |
| FR‑S2 | My Listings with status tabs (Active, Pending, Paused, Sold, Rejected, Drafts) and actions. | M |
| FR‑S3 | Favourites list with remove. | M |
| FR‑S4 | Messages inbox (buying / selling tabs). | M |
| FR‑S5 | Profile and verification status / submit verification. | M |
| FR‑S6 | Notifications list, mark read. | M |
| FR‑S7 | Settings: password, notification preferences, deletion request. | M |
| FR‑S8 | Promote a listing (choose a featured package → Paystack). Payment history. | M |

### 5.6 Admin Dashboard (`/admin`, separate layout)
| ID | Requirement | P |
|---|---|---|
| FR‑AD1 | Overview metrics: users, verified students, listings by status, open reports, payments, revenue; recent activity. | M |
| FR‑AD2 | Users: search, filter, view profile, verify / unverify, suspend, ban, reactivate. | M |
| FR‑AD3 | Verification queue: view uploaded document (signed URL), approve/reject with reason. | M |
| FR‑AD4 | Listings: search, filter by status/category, approve, reject with reason, remove, feature manually. | M |
| FR‑AD5 | Categories: create, edit, reorder, activate/deactivate; delete only if unused. | M |
| FR‑AD6 | Reports: queue, view details, resolve/dismiss with note, take action on target. | M |
| FR‑AD7 | Payments & revenue: list payments with Paystack reference and status, featured revenue, totals by period. | M |
| FR‑AD8 | Settings: platform name, contact email/phone, listing approval on/off, featured packages (price, days), commission %, marketplace‑payments flag, maintenance mode. | M |
| FR‑AD9 | Analytics charts: registrations, listings, category popularity, revenue over time. | S |
| FR‑AD10 | Audit log viewer: who did what, when, to which record, with before/after data. | M |
| FR‑AD11 | Role management (super admin only): grant/revoke admin. | M |

### 5.7 Payments
| ID | Requirement | P |
|---|---|---|
| FR‑P1 | Server initialises Paystack transaction; amount comes from the server‑side package price, never from the client. | M |
| FR‑P2 | Unique reference per attempt; idempotent processing (a reference can only be fulfilled once). | M |
| FR‑P3 | Fulfilment only after (a) verified webhook with valid `x-paystack-signature` HMAC‑SHA512, or (b) server call to Paystack's verify endpoint. Amount and currency are re‑checked. | M |
| FR‑P4 | Status tracking: `pending → success / failed / abandoned`. Failed/abandoned shown clearly to the user with retry. | M |
| FR‑P5 | Featured listing becomes active for N days from confirmation; expires automatically. | M |
| FR‑P6 | Transaction commission calculation (configurable %) implemented as a tested function, used only when marketplace payments are enabled. | M (logic) / C (live) |

## 6. Non‑Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR‑1 | Security | Server‑side data access layer scopes every query to the signed‑in user; admin actions via server‑verified role; database constraints and an append‑only audit trigger; secrets only on the server; HMAC verification on webhooks; rate limits on auth, messaging, listing creation, reporting. |
| NFR‑2 | Privacy | Phone numbers and verification documents never public. Comply with the Nigeria Data Protection Act 2023: privacy policy, purpose limitation, deletion requests. |
| NFR‑3 | Performance | Marketplace page usable on 3G: images served compressed (WebP, resized client‑side before upload), lazy‑loaded; server‑rendered first page; Lighthouse performance ≥ 80 on mobile as a target. |
| NFR‑4 | Usability | Mobile‑first; every action has loading, success and error feedback; empty states guide the next step; WCAG AA colour contrast; keyboard accessible. |
| NFR‑5 | Reliability | Payment fulfilment is idempotent; webhooks retried by Paystack are safe; database constraints back up app logic. |
| NFR‑6 | Maintainability | TypeScript strict mode; generated DB types; Zod schemas shared by forms and server; migrations in version control. |
| NFR‑7 | Scalability | Multi‑university ready (`university_id` on profiles and products); indexed queries; pagination everywhere. |
| NFR‑8 | Auditability | Every admin mutation writes an immutable audit log row in the same database transaction. |

## 7. MVP vs Future Features

| MVP (launch) | Post‑MVP (v1.1–v2) |
|---|---|
| Email/password auth, email verification, password reset | Google sign‑in; phone OTP |
| Student verification (domain + manual document) | Automated ID checks |
| Listings with images, approval workflow | Saved searches & alerts ("tell me when a HP laptop under ₦150k is listed") |
| Search, filters, sorting, pagination | Typo‑tolerant search (pg_trgm), recommendations |
| Real‑time messaging, offers, block, report | Image messages, voice notes |
| In‑app notifications | Email + web push notifications |
| Featured listings via Paystack | Sponsored placements for local businesses; vendor subscriptions |
| Admin dashboard, audit log, analytics | Moderator role with limited permissions; automated content filters |
| Commission logic (tested, feature‑flagged off) | Live marketplace payments with Paystack split payments / subaccounts and escrow, after provider approval |
| LASU only | Additional universities; per‑university admins |
| Safety tips, safe meetup spots | Seller ratings and reviews (only from completed, verified deals) |

## 8. Monetization Strategy

Ordered by when they can realistically launch:

1. **Featured listings (MVP).** A seller pays to pin a listing in the "Sponsored" section on the homepage and at the top of matching marketplace results. Packages are admin‑configurable. Suggested starting points to test (not market research — adjust after launch): 3 days ₦300, 7 days ₦600, 14 days ₦1,000. Low enough for students, simple to understand, and it involves no third‑party money — only the seller pays the platform for a service.
2. **Sponsored placements (post‑MVP).** Local businesses around LASU (phone repair, printing, food, hostels) pay for clearly labelled sponsored slots. Sold manually first; the `featured_listings` model extends to this.
3. **Vendor subscriptions (future).** Frequent sellers/student entrepreneurs pay monthly for more active listings, a shop page and analytics.
4. **Transaction commission (future, gated).** A percentage (e.g. 5%) on sales paid through the platform. This requires collecting buyer money and paying sellers, which in Nigeria means using a licensed provider's split/subaccount or escrow product and getting that use case approved. The schema, commission calculation and settings already exist; the feature is behind `marketplace_payments_enabled = false`.

**Why featured listings first:** it is revenue you can collect legally and safely on day one with a standard Paystack account, it does not make you responsible for other people's money, and it is straightforward to defend academically.

## 9. Business, Legal and Operational Considerations

- **Paystack:** test mode works immediately with a free account. Live mode requires account activation with business/compliance documents. Plan for this before launch.
- **Holding funds:** do not collect money for items on behalf of sellers in the MVP. Buyer and seller agree and pay each other directly at a public meetup. The platform displays safety advice (meet in public campus spots, inspect before paying, never pay in advance to strangers).
- **Data protection:** publish a privacy policy and terms of use; collect only needed data; store verification documents privately and delete them after a decision (configurable retention).
- **Hosting tiers:** Vercel's free Hobby plan is for non‑commercial use — fine for the project; reconsider if CampusCycle becomes a business with revenue. Neon and Cloudinary free tiers comfortably cover campus‑scale usage.
- **Email delivery:** verification and reset emails are sent through Gmail SMTP with an app password (free, roughly 500 per day).
- **Zero‑cost operation (project constraint):** the whole system runs on free tiers — see [03-development-roadmap.md § Cost](03-development-roadmap.md#cost-everything-free). Emails go through Gmail SMTP with an app password (free, ~500/day); the app lives on a free `*.vercel.app` address.
- **Moderation capacity:** with approval on, someone must review listings daily. Start with approval on; switch to auto‑publish + reporting once trust signals are good.

## 10. Success Metrics (to measure after launch — no fabricated numbers)

- Verified student sign‑ups per week.
- Listings created per week; % approved; median time to approval.
- % of listings receiving at least one enquiry within 7 days.
- Listings marked sold.
- Featured listing purchases and revenue.
- Reports per 100 listings and median resolution time.

## 11. Assumptions and Open Questions

| # | Question | Default assumption until answered |
|---|---|---|
| Q1 | ~~Student email verification?~~ **Answered:** LASU emails are long and not widely known → matric number + document photo with admin review (FR‑A7). | — |
| Q2 | ~~Docker / database?~~ **Answered:** no Docker, Supabase free project limit already used → Neon Postgres (free) with Drizzle migrations; Better Auth for login; Cloudinary for images. | — |
| Q3 | ~~Paystack?~~ **Answered:** account exists → test keys during development. | — |
| Q4 | Who else will moderate? | You are the single super admin initially. |
| Q5 | Campus locations list (e.g. main gate, faculty areas, popular hostel areas around Ojo/Iba). | Admin‑editable list; you supply the real names. |
