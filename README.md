# CampusCycle

> Give useful things a second life.

CampusCycle is a marketplace for Lagos State University (LASU) **Ojo campus** students to buy and sell new and fairly used items — laptops, phones, textbooks, hostel appliances and more — safely within the campus community.

**Status:** Core marketplace complete: accounts & student verification, listings, search, chat & offers, notifications, escrow wallet payments, admin dashboard. Next: deployment and testing. See [docs/03-development-roadmap.md](docs/03-development-roadmap.md).

## Documentation
- **Project report** (final-year): [Word](docs/report/CampusCycle%20Project%20Report.docx) · [PDF](docs/report/CampusCycle%20Project%20Report.pdf)
- **[Go-live checklist](docs/05-go-live-checklist.md)**: everything that must be done before launch (not live yet)
- **[Software documentation](docs/04-software-documentation.md)**: the complete reference (rules, journeys, admin, notifications, money, code, database, security, config, deploy, troubleshooting)
- [Product requirements](docs/01-product-requirements.md)
- [System architecture](docs/02-system-architecture.md) — diagrams, ER plan, roles, pages, security model
- [Development roadmap and costs](docs/03-development-roadmap.md) — everything runs on free tiers

## Tech stack
Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · Neon PostgreSQL · Drizzle ORM · Better Auth · Cloudinary · Paystack · Web Push · Vercel — all on free tiers.

## Getting started

Requirements: Node.js 20.9 or newer, npm, a free [Neon](https://neon.tech) database.

```bash
npm install
cp .env.example .env.local   # then fill in DATABASE_URL (and BETTER_AUTH_SECRET)
npm run db:migrate           # create all tables in your Neon database
npm run db:seed              # add LASU, categories, campus locations, featured packages
npm run dev                  # http://localhost:3000
```

| Script | What it does |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript checks |
| `npm run db:generate` | Create a new SQL migration after changing `src/db/schema` |
| `npm run db:migrate` | Apply pending migrations to the database |
| `npm run db:seed` | Insert reference data (safe to re-run; creates no users or listings) |
| `npm run db:studio` | Browse the database in a local web UI |
| `npm run admin:promote -- you@example.com` | Make an existing, email-confirmed account the super admin |

## Deploying (Vercel, free)

1. Push the code to GitHub.
2. Vercel → **Add New → Project** → import the repository (framework: Next.js, defaults are fine).
3. Vercel → **Storage** → open the `campuscycle` Neon database → **Connect Project** → choose this project. This adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` automatically.
4. Project → **Settings → Environment Variables**: add every other variable from `.env.local` (`BETTER_AUTH_SECRET`, SMTP, Cloudinary, Paystack). Set `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` to your live URL, e.g. `https://campuscycle.vercel.app`.
5. **Deploy.** After changing environment variables, redeploy (Deployments → ⋯ → Redeploy).
6. Paystack → Settings → API Keys & Webhooks → Webhook URL: `https://<your-domain>/api/paystack/webhook`.
7. Chowdeck dashboard → Webhook URL: `https://<your-domain>/api/chowdeck/webhook`. Set `CHOWDECK_API_KEY` on Vercel: it's the only Chowdeck setting (it also verifies webhooks). Test keys (`sk_test_`) go to the sandbox `console-api.chowdeck.com` automatically; live keys go to `api.chowdeck.com`.
8. cron-job.org → new job every 15 minutes: `GET https://<your-domain>/api/cron/deliveries` with header `Authorization: Bearer <CRON_SECRET>` (set `CRON_SECRET` on Vercel too).

Database migrations are applied from your computer (`npm run db:migrate`), not during the Vercel build. Run them **before** deploying code that needs new tables.

### IMPORTANT: Deliveries need two outside triggers (Vercel can't run background jobs)

Vercel is serverless: nothing runs between requests, so there are no background jobs or timers (Vercel's own cron is once a day on the free plan). Chowdeck deliveries rely on two things that call the site from outside. **Both are required on deploy day** (steps 7 and 8 above):

| Trigger | Calls | What breaks without it |
|---|---|---|
| **Chowdeck webhook** | `POST /api/chowdeck/webhook` ([route](src/app/api/chowdeck/webhook/route.ts)) | Statuses update late (only via the scheduled check, about 15–25 minutes) |
| **cron-job.org, every 15 minutes** | `GET /api/cron/deliveries` with `Authorization: Bearer <CRON_SECRET>` ([route](src/app/api/cron/deliveries/route.ts)) | No auto-cancel after 3 days, no failed-delivery alerts, no Chowdeck wallet top-ups; payouts wait until someone opens their orders |

cron-job.org can call a Vercel site like any visitor, as long as:
- the URL is the **public production domain** (preview URLs sit behind Vercel's login when Deployment Protection is on);
- `CRON_SECRET` is set on Vercel, then redeploy.

Check it by opening the URL with the header: it answers `{"ok":true,…}`, and `401` without it. Full details: [software documentation §14](docs/04-software-documentation.md#background-work-on-vercel-required).

## Email in development
If `SMTP_USER`/`SMTP_PASSWORD` are empty, confirmation and password-reset emails are **printed in the terminal** running `npm run dev` instead of being sent — copy the link from there. Add a Gmail app password to send real emails (required in production).

## Project structure
```
docs/                 Planning and architecture documents
src/app/              Routes. (public)/ holds the marketing + marketplace pages
src/components/ui/    shadcn/ui primitives, restyled to the CampusCycle brand
src/components/brand/ Logo
src/components/layout Header, footer, search, mobile menu, category rail
src/components/home/  Homepage sections
src/components/shared Reusable pieces: EmptyState, ConfirmDialog, Container
src/lib/              Site config, categories, money helpers (naira/kobo/commission), utils
src/db/schema/        Database tables (Drizzle), one file per area
drizzle/              Generated SQL migrations
scripts/seed.ts       Reference data seed
```

## Design system
All colours are tokens in [src/app/globals.css](src/app/globals.css): warm off-white background, forest green brand (`--primary`), near-black ink, plus status tokens (`success`, `warning`, `destructive`, `sponsored`). Headings use Bricolage Grotesque; body text uses Geist. Use tokens (`bg-primary`, `text-muted-foreground`, …), never raw hex values, in components.
