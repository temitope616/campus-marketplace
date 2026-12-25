<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Not deployed yet: go-live checklist

CampusCycle is **not live yet**. Everything that must be true before it takes real money (Vercel env vars, production migrations, live Paystack and Chowdeck keys, webhooks, the 15-minute cron-job.org check, opening and funding the live Chowdeck store, admin settings, first live checks) is in [docs/05-go-live-checklist.md](docs/05-go-live-checklist.md). When a change affects any of it (a new env var, an outside service, a setup step), update that checklist. Remove this section once the deploy is complete.

## IMPORTANT: Deployment-critical: deliveries depend on two outside triggers

CampusCycle runs on **Vercel**, which is serverless: code only runs while a request is being answered. There is **no always-on process**, so `node-cron`, `setInterval`, BullMQ or any other in-process scheduler or worker **will not work**. Vercel's own cron runs only once a day on the free plan. The Chowdeck delivery flow therefore depends on two things that call the site **from outside**. Both are deployment setup, not code, and both must be in place on deploy day:

1. **Chowdeck webhook (required).** Chowdeck sends `POST https://<domain>/api/chowdeck/webhook` when a delivery changes (picked up, delivered, failed). Code: `src/app/api/chowdeck/webhook/route.ts` → `storeWebhookEvent` / `processWebhookEvent` in `src/features/delivery/service.ts`. Set the URL in the Chowdeck dashboard (Settings → Developers). Requests are HMAC-SHA256 signed (`x-chowdeck-signature`) with `CHOWDECK_API_KEY` (Chowdeck's "Signing Secret" is the same value, so the key is the only Chowdeck env var). The events Chowdeck sends (checked in the sandbox) are listed in docs/04-software-documentation.md §14; Admin → Deliveries → **Webhooks & wallet log** and the console's Webhook Logs show what arrived. Test keys only work on the sandbox host `https://console-api.chowdeck.com`; never send test data to `api.chowdeck.com`.
2. **Scheduled check every 15 minutes (required), from cron-job.org.** cron-job.org sends `GET https://<domain>/api/cron/deliveries` with the header `Authorization: Bearer <CRON_SECRET>`. Code: `src/app/api/cron/deliveries/route.ts` → `sweepDeliveries()` in `src/features/delivery/service.ts`. It refreshes active deliveries from Chowdeck (catches missed webhooks), auto-cancels orders whose seller never requested a rider (3 days), flags failed deliveries to admins (48 hours), **releases payments that are due** (24 hours after delivery) and tops up the Chowdeck wallet.

Fallbacks if those are missing: opening the Orders page refreshes up to 3 of that user's deliveries and releases their due payments, and admins can press "Refresh from Chowdeck" in Admin → Deliveries. These are backups, not replacements: without the scheduled check, auto-cancels, failed-delivery flags and wallet top-ups **never** happen, and payouts wait until someone opens their orders.

Rules for code changes:
- New periodic or background work goes into `sweepDeliveries()` or a new `/api/cron/*` route guarded by `CRON_SECRET` the same way. Never an in-process timer or queue.
- Work after a response uses `after()` from `next/server`. Route handlers (webhook, cron) can't call `updateTag`; use `revalidateTag(tag, "max")` there (see `refundOrder` in `src/features/orders/service.ts`).
- Full details: `docs/04-software-documentation.md` §14 "Background work on Vercel".
