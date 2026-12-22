import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { platformSettings } from "@/db/schema";
import type { FeeSettings } from "@/lib/fees";

export type PlatformSettings = FeeSettings & {
  platformName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  listingApprovalRequired: boolean;
  maxImagesPerListing: number;
  maintenanceMode: boolean;
  marketplacePaymentsEnabled: boolean;
  autoReleaseDays: number;
  withdrawalsRequireApproval: boolean;
  minWithdrawalKobo: number;
  chowdeckAutoTopUp: boolean;
  chowdeckTopUpThresholdKobo: number;
  chowdeckTopUpAmountKobo: number;
};

const defaults: PlatformSettings = {
  platformName: "CampusCycle",
  contactEmail: null,
  contactPhone: null,
  listingApprovalRequired: true,
  maxImagesPerListing: 6,
  maintenanceMode: false,
  marketplacePaymentsEnabled: false,
  autoReleaseDays: 7,
  withdrawalsRequireApproval: true,
  minWithdrawalKobo: 100_000,
  commissionType: "percent",
  commissionRate: 5,
  commissionFixedKobo: 0,
  deliveryEarningType: "fixed",
  deliveryEarningRate: 0,
  deliveryEarningFixedKobo: 20_000,
  chowdeckAutoTopUp: true,
  chowdeckTopUpThresholdKobo: 1_000_000,
  chowdeckTopUpAmountKobo: 2_000_000,
};

/** Platform settings, cached and refreshed when an admin saves settings (tag "settings"). */
export async function getPlatformSettings(): Promise<PlatformSettings> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");
  return readSettings();
}

/** Uncached read — used wherever money is calculated, so fee changes apply immediately. */
export async function readSettings(): Promise<PlatformSettings> {
  const [row] = await db.select().from(platformSettings).where(eq(platformSettings.id, 1));
  if (!row) return defaults;
  return {
    platformName: row.platformName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    // Every listing MUST be approved by an admin before it goes live (business rule, not a toggle).
    listingApprovalRequired: true,
    maxImagesPerListing: row.maxImagesPerListing,
    maintenanceMode: row.maintenanceMode,
    marketplacePaymentsEnabled: row.marketplacePaymentsEnabled,
    autoReleaseDays: row.autoReleaseDays,
    withdrawalsRequireApproval: row.withdrawalsRequireApproval,
    minWithdrawalKobo: row.minWithdrawalKobo,
    commissionType: row.commissionType,
    commissionRate: Number(row.commissionRate),
    commissionFixedKobo: row.commissionFixedKobo,
    deliveryEarningType: row.deliveryEarningType,
    deliveryEarningRate: Number(row.deliveryEarningRate),
    deliveryEarningFixedKobo: row.deliveryEarningFixedKobo,
    chowdeckAutoTopUp: row.chowdeckAutoTopUp,
    chowdeckTopUpThresholdKobo: row.chowdeckTopUpThresholdKobo,
    chowdeckTopUpAmountKobo: row.chowdeckTopUpAmountKobo,
  };
}
