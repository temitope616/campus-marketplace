import type { Metadata } from "next";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { requireUser } from "@/lib/session";
import { AddressForm } from "./address-form";
import { ChangePasswordForm } from "./change-password-form";
import { DeletionCard } from "./deletion-card";
import { NotificationPrefsForm } from "./notification-prefs-form";
import { PushToggle } from "@/components/shared/push-toggle";
import { hasPin } from "@/lib/pin";
import { PinSettings } from "./pin-settings";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser("/dashboard/settings");
  const pinSet = await hasPin(user.id);

  return (
    <>
      <PageHeader title="Settings" description="Your address, security and notification preferences." />
      <div className="space-y-6">
        <SectionCard title="Delivery address" description={user.profile.address ? "Chowdeck riders bring your purchases here and collect your sales from here. You can change it for any single order." : "Add your address so deliveries can reach you."}>
          <div id="address" className="scroll-mt-24">
            <AddressForm
              address={user.profile.address}
              area={user.profile.deliveryArea}
              coords={user.profile.addressLat != null && user.profile.addressLng != null ? { lat: user.profile.addressLat, lng: user.profile.addressLng } : null}
            />
          </div>
        </SectionCard>

        <SectionCard title="Transaction PIN" description="Asked for before you pay from your wallet or withdraw to your bank.">
          <div id="pin" className="scroll-mt-24">
            <PinSettings hasPin={pinSet} />
          </div>
        </SectionCard>

        <SectionCard title="Change password" description="You'll stay signed in here and be signed out everywhere else.">
          <ChangePasswordForm />
        </SectionCard>

        <SectionCard title="Phone notifications" description="Get alerts on this phone or laptop even when CampusCycle is closed. Turn it on for each device you use.">
          <PushToggle />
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
