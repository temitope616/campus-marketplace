# CampusCycle — System Architecture

> Written so you can explain each decision to your supervisor.
> Diagrams use Mermaid — they render on GitHub and in VS Code (Markdown Preview Mermaid extension).
> **Revision 2:** database moved from Supabase to Neon (free‑tier project limit). Auth, storage and messaging adjusted accordingly.

---

## 1. Architecture at a Glance

CampusCycle is a **monolithic, server‑rendered web application** built with Next.js, backed by a **PostgreSQL** database hosted on Neon. All business logic and authorisation run on the server inside the Next.js app; the browser only ever talks to our own server (plus Cloudinary for image uploads and Paystack for checkout).

```mermaid
flowchart LR
    subgraph Client["Browser (phone / laptop)"]
        UI["React UI"]
    end

    subgraph Vercel["Vercel — Next.js application (Node.js)"]
        PX["Proxy (proxy.ts)<br/>optimistic route guards,<br/>maintenance mode"]
        RSC["Server Components<br/>(read data, render HTML)"]
        SA["Server Actions<br/>(validated mutations)"]
        AUTH["Better Auth<br/>/api/auth/*<br/>sessions, email verification,<br/>password reset, bans"]
        DAL["Data Access Layer<br/>src/features/*<br/>authorisation checks"]
        RH["Route Handlers<br/>/api/paystack/webhook"]
    end

    DB[("Neon PostgreSQL<br/>constraints, triggers,<br/>full-text search")]
    CL["Cloudinary<br/>product images (public)<br/>ID documents (private)"]
    PS["Paystack"]
    SMTP["Gmail SMTP"]

    UI -->|HTTPS| PX --> RSC
    UI -->|forms| SA
    UI -->|sign in / sign up| AUTH
    UI -->|signed direct upload| CL
    RSC --> DAL
    SA --> DAL
    DAL -->|SQL via Drizzle ORM| DB
    AUTH --> DB
    AUTH -->|verification & reset emails| SMTP
    SA -->|initialize payment| PS
    PS -->|signed webhook| RH --> DAL
```

### Request flow in plain words
1. A user opens a page. The **proxy** checks for a session cookie and redirects away from `/dashboard` or `/admin` if there is none (a fast, optimistic check).
2. **Server Components** call the **Data Access Layer (DAL)**. The DAL reads the session from Better Auth, checks what this user is allowed to see, and queries Postgres through Drizzle. The page arrives as ready HTML — fast on slow networks and indexable by Google.
3. Forms call **Server Actions**. Each action: verifies the session → validates input with Zod → checks permissions in the DAL → writes to the database (in a transaction when several tables change) → returns a typed success/error result for the UI.
4. **Messages** are stored in Postgres. An open conversation checks for new messages every few seconds; unread badges refresh periodically. (This "polling" approach needs no extra service and is enough for campus‑scale traffic.)
5. **Images** are compressed in the browser, then uploaded straight to Cloudinary using a short‑lived signature our server creates. The server then checks the uploaded image (owner, format, size, count) before attaching it to a listing. Student ID documents are uploaded as **private** assets that can only be viewed through signed, expiring links generated for admins.
6. **Payments:** a Server Action creates a `payments` row and asks Paystack for a checkout URL. After payment, Paystack calls our webhook; we verify its HMAC signature, re‑check the amount, and fulfil the order exactly once.

## 2. Key Technical Decisions (and how to defend them)

| Decision | Why | Alternative considered |
|---|---|---|
| **Next.js (App Router) + TypeScript** | One codebase for UI and server logic; server rendering for speed and SEO; first‑class on Vercel. TypeScript catches errors at compile time. | Separate React SPA + Express API — twice the code and deployment for one developer. |
| **PostgreSQL on Neon** | A real relational database with constraints, transactions and full‑text search. Neon's free tier needs no credit card, and the database is just a connection string — easy to move later. | Supabase (free project limit reached); MongoDB (relational data like users ↔ listings ↔ conversations fits SQL better and is easier to defend as a database design). |
| **Drizzle ORM + Drizzle Kit migrations** | Tables are defined in TypeScript, so queries are type‑checked against the real schema. Migrations are generated as plain SQL files kept in git — reviewable and repeatable. | Prisma — heavier, separate schema language and query engine. Raw SQL — no type safety. |
| **Better Auth** | Open‑source authentication that runs inside our app and stores data in our database: email/password, email verification, password reset, secure HTTP‑only session cookies, rate limiting, and an admin plugin for roles and bans. No external auth service or extra account. Passwords are hashed by the library; we never handle them. | Writing our own auth (risky); Auth.js (weaker email/password support); Clerk (paid beyond free limits, data held externally). |
| **Server‑side Data Access Layer for authorisation** | Every read/write of user data goes through functions in `src/features/*` that take the signed‑in user from the session and scope queries to them (e.g. `WHERE seller_id = currentUser.id`). Database credentials only exist on the server (`server-only` import guard). This is the pattern recommended in the Next.js security guidance. | Postgres Row Level Security — powerful, but adds complexity when the app connects as a single database user; we instead back up app checks with database constraints and triggers. |
| **Database constraints as a second line of defence** | Rules like "price > 0", "one conversation per (listing, buyer)", "a buyer can't message themselves", "matric number unique", "one pending verification per student" and "audit log can't be edited" are enforced by Postgres itself, so even an app bug can't break them. | App‑only validation. |
| **Admin actions + audit log in one transaction** | Each admin action (approve listing, suspend user…) runs inside a database transaction that performs the change and writes the audit log row together — either both happen or neither. A trigger makes the audit table append‑only. | Logging separately — a crash between the change and the log would lose the record. |
| **Server Actions + Zod** | Typed mutations without hand‑writing a REST API; the same Zod schema validates the form in the browser and again on the server. | REST/GraphQL API — more boilerplate, no added value for one web client. |
| **Cloudinary for images** | Free tier; resizes and converts images to WebP/AVIF on the fly so phones on 3G download small files; supports private "authenticated" assets for ID documents. | Storing images in the database (slow, bloats it); Vercel Blob (no on‑the‑fly resizing). |
| **Polling for messages** | No websocket service needed; works on serverless hosting; simple to explain and test. | Realtime services (Pusher/Ably) — another account and more moving parts. Can be added later without changing the database. |
| **Postgres full‑text search** | Generated `tsvector` column + GIN index gives ranked keyword search with zero extra services. | Algolia/Meilisearch — extra cost and syncing. |
| **Paystack, featured listings first** | Most widely used gateway in Nigeria; good test mode; HMAC‑signed webhooks. Featured listings don't involve holding other people's money. | Flutterwave — equally valid. |
| **shadcn/ui + Tailwind** | Accessible components whose source lives in our repo, restyled into a distinct brand. | MUI/Chakra — heavier and harder to make look unique. |

## 3. Technology Stack

| Layer | Technology | Version (pinned) | Purpose |
|---|---|---|---|
| Framework | Next.js (App Router, Cache Components) | 16.4 | Pages, routing, server rendering, Server Actions |
| UI library | React | 19.3 | Components |
| Language | TypeScript (strict) | 5.x | Type safety |
| Styling | Tailwind CSS, shadcn/ui (Radix), Lucide | 4.3 / 4.23 / 1.83 | Design system |
| Database | PostgreSQL on Neon | 16+ | Data storage |
| ORM / migrations | Drizzle ORM, Drizzle Kit, postgres.js driver | 0.45 / 0.31 / 3.4 | Type‑safe queries, SQL migrations |
| Authentication | Better Auth (+ admin plugin) | 1.7 | Sessions, verification, reset, roles, bans |
| Validation / forms | Zod, react‑hook‑form | 4.6 / 7.92 | Shared validation |
| Images | Cloudinary | SDK 2.11 | Upload, resize, private documents |
| Email | Nodemailer + Gmail SMTP | 10.6 | Verification and reset emails |
| Payments | Paystack REST API (via `fetch`) | — | Initialise, verify, webhooks |
| Dates | date‑fns | 4.4 | "Listed 2 hours ago" |
| Toasts | sonner | 2.0 | Feedback messages |
| Testing | Vitest, Playwright, PGlite (in‑memory Postgres for DB tests) | — | Quality |
| Hosting | Vercel (Hobby, free) | — | Deployment |

## 4. Database Design

### 4.1 Entity–relationship diagram

```mermaid
erDiagram
    user ||--o| profiles : "has"
    user ||--o{ session : "signs in with"
    user ||--o{ account : "credentials"
    universities ||--o{ profiles : "attends"
    universities ||--o{ campus_locations : "has"
    user ||--o{ student_verifications : "submits"

    categories ||--o{ products : "classifies"
    user ||--o{ products : "sells"
    universities ||--o{ products : "listed at"
    campus_locations |o--o{ products : "located at"
    products ||--o{ product_images : "has"

    user ||--o{ favourites : "saves"
    products ||--o{ favourites : "saved as"

    products ||--o{ conversations : "about"
    user ||--o{ conversations : "buyer / seller"
    conversations ||--o{ messages : "contains"
    user ||--o{ messages : "sends"
    user ||--o{ blocks : "blocks"

    user ||--o{ notifications : "receives"
    user ||--o{ reports : "files"
    products |o--o{ reports : "reported"

    featured_packages ||--o{ featured_listings : "bought as"
    products ||--o{ featured_listings : "promoted by"
    user ||--o{ payments : "pays"
    payments |o--o| featured_listings : "funds"

    products |o--o{ transactions : "sold in"
    transactions ||--o{ payments : "settled by"
    transactions ||--o| commissions : "earns"

    user ||--o{ admin_audit_logs : "performs"
```

### 4.2 Tables

Schema source: [src/db/schema/](../src/db/schema/). Generated SQL: [drizzle/](../drizzle/).

| Table | Purpose | Key columns / constraints |
|---|---|---|
| `user`, `session`, `account`, `verification`, `rate_limit` | Authentication (managed by Better Auth). | `user.role` (`user`/`admin`/`super_admin`), `banned`, `ban_reason`, `ban_expires` (suspension = ban with expiry). Password hashes live in `account.password`. |
| `profiles` | Marketplace profile, one per user. | PK/FK `user_id`, `university_id`, `student_status`, `department`, `phone` (private), `whatsapp_enabled`, `matric_number` (unique, private, set on approval), `verification_status`, `email_notifications`, `deletion_requested_at` |
| `universities` | Multi‑university readiness. | `name`, `short_name`, `slug` unique, optional `email_domains[]` for auto‑verification |
| `campus_locations` | Admin‑managed meetup/location list. | unique (`university_id`, `name`) |
| `student_verifications` | Matric number + document requests. | `matric_number`, `document_type` (`id_card`/`course_form`/`fees_receipt`), `document_public_id` (private Cloudinary asset), `status`, reviewer fields. **Partial unique index: one pending request per user.** |
| `categories` | Product categories. | `slug` unique, `icon`, `sort_order`, `is_active` |
| `products` | Listings. | `price` integer ₦ (**check 1–50,000,000**), title 3–100 chars, description 10–5000 chars, `condition`, `status` (draft/pending/active/paused/sold/rejected/removed), `featured_until`, generated `search_vector` (**GIN index**), `deleted_at` (soft delete) |
| `product_images` | Up to 10 images per product (setting limits to 6). | Cloudinary `public_id`, `url`, unique (`product_id`, `position`) |
| `favourites` | Saved listings. | PK (`user_id`, `product_id`) |
| `conversations` | One per (listing, buyer). | **unique (`product_id`, `buyer_id`)**, **check buyer ≠ seller**, per‑side `last_read_at` for unread counts |
| `messages` | Chat and offers. | `kind` (text/offer/system), body 1–2000 chars, **check: offer messages must have amount + status** |
| `blocks` | User blocks. | PK (`blocker_id`, `blocked_id`), check not self |
| `notifications` | In‑app notifications. | partial index on unread |
| `reports` | Complaints. | **check: must target a product or a user** |
| `featured_packages` | Promotion products. | duration 1–90 days, **price ≥ ₦100 (Paystack minimum)** |
| `featured_listings` | A promotion period. | `payment_id` unique (one promotion per payment), check `ends_at > starts_at` |
| `payments` | Paystack attempts. | **`reference` unique**, `amount_kobo`, `status`, `fulfilled_at` (idempotency guard), `provider_response` jsonb |
| `transactions`, `commissions` | Future marketplace payments. | commission rate snapshot per transaction |
| `platform_settings` | Single‑row configuration. | **check id = 1**, commission 0–100%, approval toggle, maintenance mode |
| `admin_audit_logs` | Immutable admin history. | **trigger blocks UPDATE/DELETE**; `actor_email` snapshot survives account deletion |
| `app_rate_limits` | Throttling for messages, listings, reports. | PK (`key`, `window_start`) |

**Money:** listing prices are whole naira. Everything payment‑related is in **kobo** (₦1 = 100 kobo), as Paystack requires — integers avoid rounding errors.

**Tested:** the migrations and 25 constraint checks (unique conversation, matric uniqueness, offer fields, audit log immutability, payment reference uniqueness, etc.) were run against a real PostgreSQL engine (PGlite) and all passed.

## 5. User Roles and Permissions

Checked in three layers: the proxy (redirect), the DAL (`requireUser()`, `requireVerifiedStudent()`, `requireAdmin()`, `requireSuperAdmin()` — the authoritative check on every request), and database constraints.

| Capability | Guest | Signed‑in, email not verified | Email verified (not student‑verified) | Verified student | Admin | Super admin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Browse, search, view listings | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Edit own profile, submit student verification | | ✓ | ✓ | ✓ | ✓ | ✓ |
| Favourite, message sellers, make offers | | | ✓ | ✓ | ✓ | ✓ |
| Report listings/users, block users | | | ✓ | ✓ | ✓ | ✓ |
| Create listing drafts | | | ✓ | ✓ | ✓ | ✓ |
| Publish listings, buy featured promotion | | | | ✓ | ✓ | ✓ |
| Moderate listings, reports, verifications | | | | | ✓ | ✓ |
| Suspend / ban / reactivate students | | | | | ✓ | ✓ |
| Manage categories, locations, packages | | | | | ✓ | ✓ |
| View payments, revenue, analytics, audit log | | | | | ✓ | ✓ |
| Change platform settings, grant/revoke admin | | | | | | ✓ |

Additional rules:
- `role`, `banned` and `verification_status` can never be set from user input (Better Auth marks role/ban fields `input: false`; our profile actions don't accept them).
- Better Auth's built‑in admin endpoints are restricted to `super_admin`; day‑to‑day admin actions go through our own audited server actions.
- Banned/suspended users cannot sign in, and their sessions are revoked immediately.
- Users only read conversations where they are buyer or seller; blocked pairs cannot message.
- Phone numbers and matric numbers are never included in public queries.
- The first super admin is promoted with a one‑off command (documented in the admin setup guide), never through the app.

## 6. Pages

### Public
`/` · `/marketplace` (params `q`, `category`, `condition`, `min`, `max`, `sort`, `page`) · `/listings/[id]` · `/how-it-works` · `/safety` · `/about` · `/contact` · `/terms` · `/privacy` · `/prohibited-items` · `/maintenance` · 404/error pages

### Authentication
`/login` · `/register` · `/verify-email` · `/forgot-password` · `/reset-password` · `/api/auth/*` (Better Auth handler)

### Student dashboard
`/dashboard` · `/dashboard/listings` · `/sell` · `/dashboard/listings/[id]/edit` · `/dashboard/listings/[id]/promote` · `/dashboard/payments` (+ `/callback`) · `/dashboard/favourites` · `/dashboard/messages` · `/dashboard/messages/[id]` · `/dashboard/notifications` · `/dashboard/profile` · `/dashboard/settings`

### Admin
`/admin` · `/admin/users` (+ `[id]`) · `/admin/verifications` · `/admin/listings` (+ `[id]`) · `/admin/categories` · `/admin/locations` · `/admin/reports` · `/admin/payments` · `/admin/revenue` · `/admin/featured` · `/admin/analytics` · `/admin/audit-log` · `/admin/settings` · `/admin/admins`

### API
`POST /api/paystack/webhook` · `/api/auth/*`

*(Deferred until after submission: category landing pages, public seller profiles.)*

## 7. Folder Structure

```
campus-marketplace/
├── docs/                       Planning, architecture, roadmap, report material
├── drizzle/                    Generated SQL migrations (committed to git)
├── scripts/seed.ts             Reference data: university, categories, locations, packages
├── public/                     Static assets
├── src/
│   ├── app/
│   │   ├── (public)/           Homepage, marketplace, listing pages, static pages
│   │   ├── (auth)/             login, register, verify-email, forgot/reset password
│   │   ├── (dashboard)/        /dashboard/*, /sell
│   │   ├── admin/              Separate admin layout
│   │   ├── api/auth/[...all]/  Better Auth handler
│   │   └── api/paystack/webhook/
│   ├── components/
│   │   ├── ui/                 shadcn/ui primitives (restyled)
│   │   ├── brand/ layout/ home/ shared/
│   │   ├── listings/ messaging/ admin/
│   ├── db/
│   │   ├── schema/             Table definitions (one file per area)
│   │   ├── client.ts           Drizzle client factory
│   │   └── index.ts            Server-only app database handle
│   ├── features/               Data Access Layer + Server Actions per domain
│   │   ├── auth/ listings/ messaging/ favourites/
│   │   ├── notifications/ reports/ payments/ admin/
│   ├── lib/                    auth.ts, email.ts, cloudinary.ts, money.ts, site config
│   └── proxy.ts                Route guards (Next.js 16 "proxy", formerly middleware)
├── tests/                      unit/, e2e/, db/
├── drizzle.config.ts
├── .env.example
└── README.md
```

## 8. Security Model

| Threat | Control |
|---|---|
| User reads others' messages | DAL only returns conversations where `buyer_id` or `seller_id` = session user; message queries go through the conversation check. |
| User edits another seller's listing | Every listing mutation includes `WHERE seller_id = currentUser.id`; status changes to `active` only via the admin approval action. |
| User makes themselves admin | `role` is not accepted from any input; only a super admin action (audited) can change it. |
| Banned user keeps using the app | Better Auth rejects sign‑in for banned users and their sessions are deleted on ban. |
| Fake payment success | Fulfilment only after verified webhook signature or server‑side verify call; amount, currency and reference re‑checked; `fulfilled_at` makes it idempotent. |
| Tampered price | Package prices read from the database on the server; the client sends only `package_id`. |
| Malicious uploads | Signed uploads restricted to image formats and size; server verifies each image's owner folder, format and dimensions with Cloudinary before saving; ID documents stored as private assets. |
| Brute force / spam | Better Auth rate limits auth endpoints (stored in Postgres); app rate limits on messages, listings and reports; email + student verification. |
| Leaked secrets | Database URL, auth secret, Cloudinary secret and Paystack secret only in server environment variables; `server-only` guard on database and secret modules; `.env*` git‑ignored. |
| XSS | React escapes output; user text rendered as plain text. |
| CSRF | Better Auth validates origin on auth requests; Server Actions are POST‑only with origin checks built into Next.js. |
| SQL injection | All queries are parameterised by Drizzle. |
| Admin route access | Proxy redirect + `requireAdmin()` in every admin page and action. Hiding the link is never relied on. |

## 9. Payment Flow (Featured Listing)

```mermaid
sequenceDiagram
    actor S as Seller
    participant App as Next.js (server)
    participant DB as Postgres
    participant P as Paystack

    S->>App: Choose package for listing (package_id)
    App->>DB: Check seller owns active listing; read package price
    App->>DB: Insert payment (reference, amount, status=pending)
    App->>P: POST /transaction/initialize (email, amount in kobo, reference, callback_url)
    P-->>App: authorization_url
    App-->>S: Redirect to Paystack checkout
    S->>P: Pays (card / bank / USSD / transfer)
    P->>App: Webhook charge.success (signed)
    App->>App: Verify HMAC-SHA512 signature with secret key
    App->>DB: Transaction: lock payment row, check amount & not fulfilled, mark success, create featured_listing, set product.featured_until, notify seller
    App-->>P: 200 OK
    P-->>S: Redirect to /dashboard/payments/callback?reference=...
    S->>App: Callback page
    App->>P: GET /transaction/verify/:reference (in case webhook is late)
    App->>DB: Same fulfil step (no-op if already fulfilled)
    App-->>S: "Your listing is featured until ..."
```
