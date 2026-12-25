# Go-live checklist

**Status: not live yet.** Work through this list before CampusCycle takes real money. When every box is ticked, remove the "Not deployed yet" notice at the top of [AGENTS.md](../AGENTS.md) and the link in the README.

How the deploy itself works (Vercel, Neon, migrations) is in the [README](../README.md#deploying-vercel-free) and [software documentation §14](04-software-documentation.md). This page is the list of everything that has to be true on launch day.

## 1. Decisions and accounts

- [ ] **Vercel plan.** The free Hobby plan is for non-commercial use. CampusCycle takes a commission, so Vercel can ask for the Pro plan ($20/month) once it earns money. Decide before launch.
- [ ] **Domain.** The `*.vercel.app` address or a custom domain. Every URL below uses it, so pick it first.
- [ ] **Paystack live keys.** Paystack issues them only after it verifies the business.
- [ ] **Chowdeck live account.** The vendor must be active on the live side, and the live **store must be open** (see section 5).
- [ ] **Go live as a pair.** Switch Paystack and Chowdeck to live keys **together**. With Paystack in test mode, the Chowdeck wallet's automatic top-up is skipped (no real transfer can be sent); with Chowdeck in the sandbox, no real rider comes.

## 2. Database (Neon)

- [ ] Connect the Neon database to the Vercel project (adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED`).
- [ ] From your computer, against the **production** database: `npm run db:migrate` (all migrations, through 0011), then `npm run db:seed` (LASU, categories, campus locations, featured packages; safe to re-run).
- [ ] Sign up with your own account, confirm the email, then `npm run admin:promote -- you@example.com` to make it the super admin.

## 3. Environment variables on Vercel

Set these for **Production**, then redeploy (Deployments → ⋯ → Redeploy). Nothing else is needed.

| Variable | Live value |
|---|---|
| `NEXT_PUBLIC_SITE_URL`, `BETTER_AUTH_URL` | The production URL, e.g. `https://campuscycle.vercel.app` (both the same) |
| `BETTER_AUTH_SECRET` | A new long random string (not the one from development) |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Added by the Neon connection |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | Gmail address and app password. Without them sign-up emails aren't sent and nobody can confirm an account |
| `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Cloudinary account |
| `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | **Live** keys (`sk_live_…`, `pk_live_…`) |
| `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` | Web push keys. Without the private key, push is silently off |
| `CHOWDECK_API_KEY` | The **live** key (`sk_live_…`). The only Chowdeck setting: it picks the live API and also verifies webhooks |
| `CRON_SECRET` | A long random string; cron-job.org sends it (section 4) |

Leave `CHOWDECK_API_BASE` **unset** in production (it's only for tests).

## 4. Outside services that call the site

Vercel is serverless: nothing runs between requests, so these outside callers are **required**, not optional. Use the public production domain; preview URLs sit behind Vercel's login.

- [ ] **Paystack webhook:** Paystack → Settings → API Keys & Webhooks → `https://<domain>/api/paystack/webhook`.
- [ ] **Chowdeck webhook:** the **live** console's webhook URL → `https://<domain>/api/chowdeck/webhook`.
- [ ] **cron-job.org, every 15 minutes:** `GET https://<domain>/api/cron/deliveries` with header `Authorization: Bearer <CRON_SECRET>`. It catches missed webhooks, auto-cancels orders a seller ignored for 3 days, flags stuck failed deliveries, releases payments 24 hours after delivery and tops up the Chowdeck wallet. Check: with the header the URL answers `{"ok":true,…}`, without it `401`; the job's history shows each run.
- [ ] **Paystack transfers** (withdrawals and Chowdeck top-ups use the Paystack Transfers API): make sure transfers are enabled on the live account and that Paystack doesn't hold API transfers for an OTP (Paystack → Settings → Preferences), or automatic payouts and top-ups will wait.

## 5. Chowdeck live specifics

- [ ] **Open the live store.** It was left closed after testing on 23 Dec 2026. While it's closed, every booking fails with "not taking orders". Open it in the dashboard, or with `PUT https://api.chowdeck.com/merchant/<merchant reference>` and `{"is_open": true}` using the live key.
- [ ] **Store hours cover rider hours.** Riders work 08:00–21:00 Lagos time; the store was set to open at 09:00. Set it to open by 08:00, or the first hour of rider time is lost.
- [ ] **Fund the live wallet** by bank transfer to its virtual account (shown in Admin → Deliveries; it was 9653032649, Paystack-Titan). After that, the automatic top-up keeps it above the threshold.
- [ ] **Signing Secret check.** In the sandbox the Signing Secret is the API key itself; live is unconfirmed. Check the live console's Signing Secret matches the live key. If it doesn't, the app needs a separate secret again (a small change in `isValidWebhook`, `src/lib/chowdeck.ts`).

## 6. Admin settings (in the app, as super admin)

- [ ] **Admin → Settings → turn on marketplace payments and save.** Until settings are saved once, payments stay **off** (the built-in default).
- [ ] Check the commission (default 5%), the delivery fee CampusCycle adds, the minimum withdrawal and whether withdrawals need approval.
- [ ] Check the Chowdeck top-up threshold (default ₦10,000) and amount (default ₦20,000).

## 7. First live checks

Do these yourself, with small amounts, right after launch.

- [ ] Sign up a new account: the confirmation email arrives and the link works.
- [ ] Turn on push notifications on your phone and check one arrives.
- [ ] Buy a cheap item with a real card through Paystack; the order and wallet entries look right.
- [ ] **One real Chowdeck booking** between 08:00 and 21:00 (the cheapest trip is about ₦1,500). Check the tracking link, the webhook log (Admin → Deliveries → Webhooks & wallet log, and the console's Webhook Logs show 200s), then either let it deliver or cancel it and check the wallet refund.
- [ ] cron-job.org history shows successful runs every 15 minutes.
- [ ] A small real withdrawal reaches a bank account.

## 8. After launch

- [ ] Remove the "Not deployed yet" notice from AGENTS.md and the README link.
- [ ] Mark this page done (or delete it) so nobody follows it again by mistake.
