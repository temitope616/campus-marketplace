# CampusCycle — Development Roadmap (fast track)

The submission deadline is close, so phases are compressed and run back‑to‑back. I write the code; your time goes on account setup, testing each phase, and confirming before the next one.

## Fast‑track phases

| Phase | What gets built | Done when… |
|---|---|---|
| **1. Planning** ✅ | PRD, architecture, roadmap. | Agreed. |
| **2. Setup & design system** | Next.js + TypeScript + Tailwind + shadcn/ui, brand tokens, logo, core components, site shell, `.env.example`, git. | `npm run dev` shows the branded shell; build and lint pass. |
| **3. Database** ✅ (code) | Neon Postgres, Drizzle schema for all 26 tables, SQL migrations, append‑only audit trigger, reference data seed. | Migrations + 25 constraint checks pass on Postgres; you run them on Neon. |
| **4. Auth & verification** | Register, login, logout, email verification, password reset/change, profile edit, matric number + document verification, route guards. | Full auth cycle with real emails. |
| **5 + 6. Marketplace & selling** | Homepage, marketplace (search/filter/sort/pagination), product details, favourites, sell flow with image upload, edit/pause/sold/delete, static/legal pages. | A verified student lists an item; a guest finds it on a phone. |
| **7 + 8. Dashboard & messaging** | Student dashboard, real‑time chat, offers, block/report, notifications. | Two accounts chat live; a third can't see it. |
| **9. Admin** | Users, verifications, listings moderation, categories, reports, settings, roles, audit log, overview stats + simple charts. | Admin runs the platform; every action logged. |
| **10. Payments** | Paystack test mode: featured listings, signed webhook, idempotent fulfilment, payment history, admin revenue, commission logic (flagged off). | Test card features a listing; replayed webhook doesn't double‑fulfil. |
| **11 + 12. Test & deploy** | Unit + E2E tests on critical flows, security pass, deploy to Vercel, README and guides, report chapter support. | Live on a public URL. |

**Deferred to after submission** (to save time): separate category landing pages (the marketplace category filter covers this), public seller profile pages, WhatsApp contact button, email notifications, advanced analytics.

## Cost: everything free

The project can be built, defended and run by early users for **₦0**.

| Service | Free tier | What would ever cost money |
|---|---|---|
| Neon (database) | Free plan, 0.5 GB storage per project — plenty, since images live in Cloudinary. The database sleeps when idle and wakes automatically on the next request (first request may take a second). | Nothing unless you outgrow it. |
| Cloudinary (images) | Free plan with monthly credits for storage, bandwidth and resizing | Nothing at campus scale. |
| Better Auth (login) | Open‑source library inside the app — no account | Nothing. |
| Vercel | Hobby plan, free `campuscycle.vercel.app`‑style address | Hobby is meant for non‑commercial use. Fine for the project; reconsider only if it becomes a real business with revenue. |
| Paystack | Free account; test mode is completely free | No monthly fee ever. In live mode Paystack keeps a small fee from each payment it processes — it comes out of the money received, never from your pocket. |
| Email (verification, password reset) | Gmail SMTP with an app password, ~500 emails/day | Nothing. |
| GitHub | Free | Nothing. |
| Domain name | Not needed — use the free `.vercel.app` address | Optional later. |
| Node.js, Drizzle Kit, all npm packages | Free and open source | Nothing. |

No credit card is required for any of these.

## Things you'll need to set up (at the right phase)
| When | Item |
|---|---|
| Phase 2 | GitHub account (optional until deployment) |
| Phase 3 | Neon account + one project named `campuscycle` (copy the connection string into `.env.local`) |
| Phase 4 | Cloudinary account (copy cloud name, API key, API secret) |
| Phase 4 | Gmail app password for sending emails (I'll walk you through it) |
| Phase 10 | Paystack **test** secret and public keys (Settings → API Keys & Webhooks) |
| Phase 12 | Vercel account (sign in with GitHub) |
