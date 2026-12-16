import { BadgeCheck, Clock, Lock, ShieldAlert } from "lucide-react";
import { SectionCard } from "@/components/dashboard/page-header";
import { documentTypeLabels } from "@/features/profile/schemas";
import { VerificationForm } from "./verification-form";

type Latest = {
  status: "pending" | "approved" | "rejected";
  matricNumber: string;
  documentType: keyof typeof documentTypeLabels;
  reviewNote: string | null;
  createdAt: Date;
} | null;

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

export function VerificationSection({
  status,
  emailVerified,
  latest,
  uploadsEnabled,
}: {
  status: "unverified" | "pending" | "verified" | "rejected";
  emailVerified: boolean;
  latest: Latest;
  uploadsEnabled: boolean;
}) {
  return (
    <div id="verification" className="scroll-mt-24">
      <SectionCard
        title="Student verification"
        description="Only verified LASU students can publish listings. Verify with your ID card and a selfie, or with a school document (course form, exam form, portal or fees page). Everything you upload is private — only CampusCycle admins see it."
      >
        {status === "verified" && (
          <StatusRow icon={BadgeCheck} tone="success" title="You're a verified LASU student">
            Buyers see a verified badge next to your name.
          </StatusRow>
        )}

        {status === "pending" && (
          <StatusRow icon={Clock} tone="warning" title="Under review">
            Submitted {latest ? dateFormat.format(latest.createdAt) : "recently"}
            {latest ? ` · ${documentTypeLabels[latest.documentType]} · matric ${latest.matricNumber}` : ""}. We&apos;ll
            notify you once an admin has checked it.
          </StatusRow>
        )}

        {(status === "unverified" || status === "rejected") && (
          <div className="space-y-5">
            {status === "rejected" && (
              <StatusRow icon={ShieldAlert} tone="destructive" title="Your last request wasn't approved">
                {latest?.reviewNote ? `Reason: ${latest.reviewNote}` : "Please submit a clearer photo of a valid document."}
              </StatusRow>
            )}
            {!emailVerified ? (
              <StatusRow icon={Lock} tone="muted" title="Confirm your email first">
                Check your inbox for the confirmation link we sent when you registered.
              </StatusRow>
            ) : !uploadsEnabled ? (
              <StatusRow icon={Lock} tone="muted" title="Verification opens soon">
                Document uploads aren&apos;t available yet. Please check back shortly.
              </StatusRow>
            ) : (
              <VerificationForm />
            )}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

const tones = {
  success: "bg-brand-tint text-accent-foreground",
  warning: "bg-warning-tint text-warning",
  destructive: "bg-destructive/8 text-destructive",
  muted: "bg-muted text-muted-foreground",
} as const;

function StatusRow({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof tones;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${tones[tone]}`}>
        <Icon className="size-4" />
      </span>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}
