import type { Metadata } from "next";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { requireUser } from "@/lib/session";
import { ChangePasswordForm } from "./change-password-form";
import { DeletionCard } from "./deletion-card";
import { NotificationPrefsForm } from "./notification-prefs-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser("/dashboard/settings");

  return (
    <>
      <PageHeader title="Settings" description="Security and notification preferences." />
      <div className="space-y-6">
        <SectionCard title="Change password" description="You'll stay signed in here and be signed out everywhere else.">
          <ChangePasswordForm />
        </SectionCard>

        <SectionCard title="Notifications" description="In-app notifications are always on.">
          <NotificationPrefsForm emailNotifications={user.profile.emailNotifications} />
        </SectionCard>

        <SectionCard title="Delete account" description="Permanently remove your account, listings and messages.">
          <DeletionCard requestedAt={user.profile.deletionRequestedAt?.toISOString() ?? null} />
        </SectionCard>
      </div>
    </>
  );
}
