/**
 * Promote an existing account to super admin.
 * This is deliberately a command-line step, never something the website can do.
 *
 * Run:  npm run admin:promote -- you@example.com
 */
import { eq } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { adminAuditLogs, user } from "../src/db/schema";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Use real environment variables.
}

const email = process.argv.slice(2).find((a) => !a.startsWith("--"))?.trim().toLowerCase();
/** --confirm-email: owner bootstrap — mark the email as confirmed (use only for your own account). */
const confirmEmail = process.argv.includes("--confirm-email");
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!email) {
  console.error("Usage: npm run admin:promote -- you@example.com");
  process.exit(1);
}
if (!url) {
  console.error("DATABASE_URL is not set in .env.local");
  process.exit(1);
}

async function main() {
  const { db, client } = createDb(url!, { max: 1 });
  try {
    const [account] = await db.select().from(user).where(eq(user.email, email!));
    if (!account) {
      console.error(`No account found for ${email}. Register on the website first, then run this again.`);
      process.exit(1);
    }
    if (!account.emailVerified && !confirmEmail) {
      console.error(`${email} hasn't confirmed their email yet.`);
      console.error(`Click the link in the confirmation email, or (for YOUR OWN account only) run:`);
      console.error(`  npm run admin:promote -- ${email} --confirm-email`);
      process.exit(1);
    }
    if (account.role === "super_admin" && account.emailVerified) {
      console.log(`${email} is already a super admin.`);
      return;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(user)
        .set({ role: "super_admin", ...(confirmEmail ? { emailVerified: true } : {}) })
        .where(eq(user.id, account.id));
      await tx.insert(adminAuditLogs).values({
        actorId: null,
        actorEmail: "system (command line)",
        action: "user.promote_super_admin",
        targetTable: "user",
        targetId: account.id,
        before: { role: account.role, emailVerified: account.emailVerified },
        after: { role: "super_admin", emailVerified: account.emailVerified || confirmEmail },
        reason: confirmEmail
          ? "Initial admin setup via scripts/make-super-admin.ts (email confirmed by owner from the command line)"
          : "Initial admin setup via scripts/make-super-admin.ts",
      });
    });
    console.log(`✓ ${email} is now a super admin. Log out and back in to see the admin menu.`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
