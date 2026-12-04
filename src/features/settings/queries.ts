import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { platformSettings } from "@/db/schema";

export type PlatformSettings = {
  platformName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  listingApprovalRequired: boolean;
  maxImagesPerListing: number;
  maintenanceMode: boolean;
};

const defaults: PlatformSettings = {
  platformName: "CampusCycle",
  contactEmail: null,
  contactPhone: null,
  listingApprovalRequired: true,
  maxImagesPerListing: 6,
  maintenanceMode: false,
};

/** Platform settings, cached and refreshed when an admin saves settings (tag "settings"). */
export async function getPlatformSettings(): Promise<PlatformSettings> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");
  const [row] = await db.select().from(platformSettings).where(eq(platformSettings.id, 1));
  if (!row) return defaults;
  return {
    platformName: row.platformName,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    listingApprovalRequired: row.listingApprovalRequired,
    maxImagesPerListing: row.maxImagesPerListing,
    maintenanceMode: row.maintenanceMode,
  };
}
