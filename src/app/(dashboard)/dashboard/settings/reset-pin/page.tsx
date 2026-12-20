import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { isValidResetToken } from "@/lib/pin";
import { requireUser } from "@/lib/session";
import { ResetPinForm } from "./reset-pin-form";

export const metadata: Metadata = { title: "Reset transaction PIN", robots: { index: false } };

/** Opened from the link in the "Reset your transaction PIN" email. */
export default async function ResetPinPage({ searchParams }: PageProps<"/dashboard/settings/reset-pin">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  const user = await requireUser(`/dashboard/settings/reset-pin?token=${encodeURIComponent(token)}`);
  const valid = await isValidResetToken(user.id, token);

  return (
    <div className="mx-auto max-w-md">
      <PageHeader title="Choose a new PIN" description="This PIN is asked for before you pay from your wallet or withdraw." />
      {valid ? (
        <ResetPinForm token={token} />
      ) : (
        <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card">
          <p className="text-sm">This reset link is invalid or has expired (links last 30 minutes and work once). Make sure you&apos;re logged in to the same account the email was sent to.</p>
          <Button asChild>
            <Link href="/dashboard/settings#pin">Request a new link</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
