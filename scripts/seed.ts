/**
 * Seeds REFERENCE data required for the app to work:
 * university, categories, campus locations and featured-listing packages.
 *
 * Safe to run many times (existing rows are left alone).
 * It does NOT create any users or product listings.
 *
 * Run: npm run db:seed
 */
import { eq } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { campusLocations, categories, featuredPackages, universities } from "../src/db/schema";
import { initialCategories } from "../src/lib/categories";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Use real environment variables.
}

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Add it to .env.local first.");
  process.exit(1);
}

// Admins can rename/add/disable these in the dashboard. Use real place names students know.
const LASU_LOCATIONS = [
  "Ojo campus – Main gate",
  "Ojo campus – Faculty area",
  "Ojo campus – Library area",
  "Off-campus hostels – Iba",
  "Off-campus hostels – Ojo",
  "Epe campus",
  "Ikeja campus (LASUCOM)",
  "Other (describe in listing)",
];

// Starting prices to test with — adjust in the admin dashboard. Amounts in kobo.
const FEATURED_PACKAGES = [
  { name: "3-day boost", durationDays: 3, priceKobo: 30_000, sortOrder: 1 },
  { name: "7-day boost", durationDays: 7, priceKobo: 60_000, sortOrder: 2 },
  { name: "14-day boost", durationDays: 14, priceKobo: 100_000, sortOrder: 3 },
];

async function main() {
  const { db, client } = createDb(url!, { max: 1 });

  try {
    await db
      .insert(universities)
      .values({
        name: "Lagos State University",
        shortName: "LASU",
        slug: "lasu",
        emailDomains: [], // optional: add LASU student email domain(s) to auto-verify
      })
      .onConflictDoNothing({ target: universities.slug });

    const [lasu] = await db.select().from(universities).where(eq(universities.slug, "lasu"));
    console.log(`✓ University: ${lasu.name}`);

    await db
      .insert(categories)
      .values(initialCategories.map((c, index) => ({ ...c, sortOrder: index })))
      .onConflictDoNothing({ target: categories.slug });
    console.log(`✓ Categories: ${initialCategories.length}`);

    await db
      .insert(campusLocations)
      .values(LASU_LOCATIONS.map((name, index) => ({ universityId: lasu.id, name, sortOrder: index })))
      .onConflictDoNothing();
    console.log(`✓ Campus locations: ${LASU_LOCATIONS.length}`);

    const existingPackages = await db.select({ id: featuredPackages.id }).from(featuredPackages).limit(1);
    if (existingPackages.length === 0) {
      await db.insert(featuredPackages).values(FEATURED_PACKAGES);
      console.log(`✓ Featured packages: ${FEATURED_PACKAGES.length}`);
    } else {
      console.log("• Featured packages already exist — skipped");
    }

    console.log("\nSeed complete.");
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
