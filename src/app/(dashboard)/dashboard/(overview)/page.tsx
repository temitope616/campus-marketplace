import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, CircleCheck, Clock, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { FormAlert } from "@/components/forms/form-controls";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser("/dashboard");
  const params = await searchParams;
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

      <p className="mt-6 text-sm text-muted-foreground">
        Your listings, favourites and messages will appear here as those features go live.
      </p>
    </>
  );
}
