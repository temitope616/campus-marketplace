import { readSettings } from "@/features/settings/queries";
import { requireAdmin } from "@/lib/session";
import { getAllPackages } from "@/features/featured/queries";
import { SettingsForm } from "./settings-form";
import { PackagesForm } from "./packages-form";

export const metadata = { title: "Settings & fees" };

export default async function AdminSettingsPage() {
  const admin = await requireAdmin();
  const [s, packages] = await Promise.all([readSettings(), getAllPackages()]);
  return (
    <>
      <h1 className="text-2xl font-semibold">Settings &amp; fees</h1>
      <p className="mt-1 text-sm text-muted-foreground">Control how CampusCycle earns money and how the platform behaves. Every change is recorded in the audit log.</p>
      {!admin.isSuperAdmin && <p className="mt-4 rounded-lg bg-warning-tint px-3.5 py-3 text-sm text-warning">Only the super admin can change these settings.</p>}
      <SettingsForm
        canEdit={admin.isSuperAdmin}
        initial={{
          commissionType: s.commissionType,
          commissionRate: String(s.commissionRate),
          commissionFixed: String(s.commissionFixedKobo / 100),
          deliveryEarningType: s.deliveryEarningType,
          deliveryEarningRate: String(s.deliveryEarningRate),
          deliveryEarningFixed: String(s.deliveryEarningFixedKobo / 100),
          marketplacePaymentsEnabled: s.marketplacePaymentsEnabled,
          listingApprovalRequired: s.listingApprovalRequired,
          withdrawalsRequireApproval: s.withdrawalsRequireApproval,
          autoReleaseDays: String(s.autoReleaseDays),
          minWithdrawal: String(s.minWithdrawalKobo / 100),
          maxImagesPerListing: String(s.maxImagesPerListing),
          contactEmail: s.contactEmail ?? "",
          contactPhone: s.contactPhone ?? "",
          chowdeckAutoTopUp: s.chowdeckAutoTopUp,
          chowdeckTopUpThreshold: String(s.chowdeckTopUpThresholdKobo / 100),
          chowdeckTopUpAmount: String(s.chowdeckTopUpAmountKobo / 100),
        }}
      />
      <PackagesForm packages={packages} canEdit={admin.isSuperAdmin} />
    </>
  );
}
