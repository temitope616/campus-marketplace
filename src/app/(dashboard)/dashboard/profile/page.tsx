import type { Metadata } from "next";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { FormAlert } from "@/components/forms/form-controls";
import { getLatestVerification } from "@/features/profile/queries";
import { isCloudinaryConfigured } from "@/lib/env";
import { requireUser } from "@/lib/session";
import { AvatarUploader } from "./avatar-uploader";
import { ProfileForm } from "./profile-form";
import { VerificationSection } from "./verification-section";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/dashboard/profile">) {
  const user = await requireUser("/dashboard/profile");
  const [params, latestVerification] = await Promise.all([searchParams, getLatestVerification(user.id)]);
  const uploadsEnabled = isCloudinaryConfigured();

  return (
    <>
      <PageHeader title="Profile" description="How you appear to other students, and your verification status." />

      {params.verify === "required" && (
        <FormAlert
          className="mb-6"
          state={{ status: "error", message: "You need to verify your student status before you can publish listings." }}
        />
      )}

      <div className="space-y-6">
        <SectionCard title="Your details" description="Your name and photo are shown on your listings. Your phone number is private.">
          <AvatarUploader name={user.name} image={user.image} uploadsEnabled={uploadsEnabled} />
          <div className="mt-6 border-t border-border pt-6">
            <ProfileForm
              defaults={{
                name: user.name,
                email: user.email,
                phone: user.profile.phone ?? "",
                department: user.profile.department ?? "",
                studentStatus: user.profile.studentStatus,
                whatsappEnabled: user.profile.whatsappEnabled,
              }}
            />
          </div>
        </SectionCard>

        <VerificationSection
          status={user.profile.verificationStatus}
          emailVerified={user.emailVerified}
          latest={latestVerification}
          uploadsEnabled={uploadsEnabled}
        />
      </div>
    </>
  );
}
