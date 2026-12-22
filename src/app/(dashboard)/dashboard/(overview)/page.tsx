import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CircleCheck, Clock, Mail, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { FormAlert } from "@/components/forms/form-controls";
import { requireUser } from "@/lib/session";
import { PushToggle } from "@/components/shared/push-toggle";
import { getUnreadCounts } from "@/features/messaging/queries";
import { db } from "@/db";
import { sql } from "drizzle-orm";

async function getDashboardStats(userId: string) {
  const [row] = await db.execute<{ active: number; sold: number; favourites: number }>(sql`
    SELECT
      (SELECT count(*)::int FROM products WHERE seller_id = ${userId} AND status = 'active' AND deleted_at IS NULL) AS active,
      (SELECT count(*)::int FROM products WHERE seller_id = ${userId} AND status = 'sold' AND deleted_at IS NULL) AS sold,
      (SELECT count(*)::int FROM favourites WHERE user_id = ${userId}) AS favourites
  `);
  return row ?? { active: 0, sold: 0, favourites: 0 };
}
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const [params, stats, unread] = await Promise.all([searchParams, getDashboardStats(user.id), getUnreadCounts(user.id)]);
  const firstName = user.name.split(" ")[0];
  const status = user.profile.verificationStatus;

  const steps = [
    {
      done: user.emailVerified,
      icon: Mail,
      title: "Confirm your email",
      body: "Done — your email is confirmed.",
    },
    {
      done: status === "verified",
      pending: status === "pending",
      icon: BadgeCheck,
      title: "Verify you're a LASU student",
      body:
        status === "verified"
          ? "Verified. Buyers see a badge on your listings."
          : status === "pending"
            ? "Under review — we'll notify you when it's done."
            : status === "rejected"
              ? "Your last request wasn't approved. See the reason and try again."
              : "Add your matric number and a photo of your student ID to start selling.",
      href: status === "verified" || status === "pending" ? undefined : "/dashboard/profile#verification",
      cta: "Verify now",
    },
    {
      done: Boolean(user.profile.phone),
      icon: Phone,
      title: "Add a phone number",
      body: user.profile.phone
        ? "Added. It stays private unless you turn on WhatsApp contact."
        : "Optional, but needed if you want buyers to reach you on WhatsApp.",
      href: user.profile.phone ? undefined : "/dashboard/profile",
      cta: "Add phone",
    },
  ];

  return (
    <>
      <PageHeader title={`Hi, ${firstName}`} description="Here's what's happening with your CampusCycle account." />

      {params.verified && (
        <FormAlert className="mb-6" state={{ status: "success", message: "Email confirmed. Welcome to CampusCycle!" }} />
      )}

      <PushToggle variant="banner" />

      {(!user.profile.address || !user.profile.deliveryArea) && (
        <Link href="/dashboard/settings#address" className="mb-6 flex items-start gap-3 rounded-xl border border-primary/30 bg-brand-tint px-4 py-3 text-sm text-accent-foreground transition-colors hover:bg-brand-tint/70">
          <MapPin className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="block font-semibold">{user.profile.address ? "Add the street or area of your address" : "Add your address"}</span>
            {user.profile.address ? "Chowdeck riders find you by street or area (hostel names alone can't be found). Tap to add it in Settings." : "Every account needs an address so Chowdeck deliveries can reach you. Tap to add it in Settings."}
          </span>
        </Link>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Live listings", value: stats.active, href: "/dashboard/listings?tab=active" },
          { label: "Sold", value: stats.sold, href: "/dashboard/listings?tab=sold" },
          { label: "Saved items", value: stats.favourites, href: "/dashboard/favourites" },
          { label: "Unread chats", value: unread.messages, href: "/dashboard/messages" },
        ].map((s) => (
          <Link key={s.label} href={s.href} className="rounded-xl border border-border bg-card p-4 shadow-card transition-colors hover:border-primary/40">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular">{s.value}</p>
          </Link>
        ))}
      </div>

      <section className="rounded-xl border border-border bg-card shadow-card">
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <h2 className="font-sans text-base font-semibold tracking-normal">Get ready to sell</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {steps.filter((s) => s.done).length} of {steps.length} done
          </p>
        </div>
        <ul className="divide-y divide-border">
          {steps.map((step) => (
            <li key={step.title} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full",
                  step.done
                    ? "bg-primary text-primary-foreground"
                    : step.pending
                      ? "bg-warning-tint text-warning"
                      : "bg-muted text-muted-foreground"
                )}
              >
                {step.done ? <CircleCheck className="size-4" /> : step.pending ? <Clock className="size-4" /> : <step.icon className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{step.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{step.body}</p>
              </div>
              {!step.done && step.href && (
                <Button asChild size="sm" variant="outline">
                  <Link href={step.href}>
                    {step.cta}
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              )}
            </li>
          ))}
        </ul>
      </section>

    </>
  );
}
