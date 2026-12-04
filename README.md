# CampusCycle

> Give useful things a second life.

CampusCycle is a marketplace for Lagos State University (LASU) students to buy and sell new and fairly used items — laptops, phones, textbooks, hostel appliances and more — safely within the campus community.

**Status:** Phases 1–4 complete (planning, design system, database, authentication & student verification). See [docs/03-development-roadmap.md](docs/03-development-roadmap.md).

## Documentation
- [Product requirements](docs/01-product-requirements.md)
- [System architecture](docs/02-system-architecture.md) — diagrams, ER plan, roles, pages, security model
- [Development roadmap and costs](docs/03-development-roadmap.md) — everything runs on free tiers

## Tech stack
Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · Neon PostgreSQL · Drizzle ORM · Better Auth · Cloudinary · Paystack · Vercel — all on free tiers.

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
