/**
 * Better Auth configuration (server only).
 *
 * - Email + password with required email verification
 * - Password reset by email
 * - Sessions in HTTP-only cookies, stored in Postgres
 * - Admin plugin: user.role and bans (suspension = ban with an expiry date)
 *
 * Better Auth's own admin HTTP endpoints are restricted to "super_admin".
 * Everyday admin work (suspending students, etc.) goes through our audited
 * server actions instead, which allow "admin" too.
 */
import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { adminAc, defaultAc } from "better-auth/plugins/admin/access";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendEmail } from "./email";
import { resetPasswordEmail, verificationEmail } from "./email-templates";
import { getSiteUrl } from "./env";

export const auth = betterAuth({
  baseURL: getSiteUrl(),
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins: [getSiteUrl()],

  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: false,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({ to: user.email, ...resetPasswordEmail(user.name, url) });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({ to: user.email, ...verificationEmail(user.name, url) });
    },
    // Optional shortcut: emails on a configured university domain count as student verification.
    afterEmailVerification: async (user) => {
      const domain = user.email.split("@")[1]?.toLowerCase();
      if (!domain) return;
      const [profile] = await db
        .select({ verificationStatus: schema.profiles.verificationStatus, emailDomains: schema.universities.emailDomains })
        .from(schema.profiles)
        .innerJoin(schema.universities, eq(schema.profiles.universityId, schema.universities.id))
        .where(eq(schema.profiles.userId, user.id));
      if (profile && profile.emailDomains.map((d) => d.toLowerCase()).includes(domain)) {
        await db
          .update(schema.profiles)
          .set({ verificationStatus: "verified", verifiedAt: new Date() })
          .where(
            and(
              eq(schema.profiles.userId, user.id),
              inArray(schema.profiles.verificationStatus, ["unverified", "rejected"])
            )
          );
      }
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh expiry daily when used
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 60 * 15, max: 3 },
      "/send-verification-email": { window: 60 * 15, max: 3 },
    },
  },

  databaseHooks: {
    user: {
      create: {
        // Every account gets a marketplace profile at LASU (the only active university for now).
        after: async (user) => {
          const [university] = await db
            .select({ id: schema.universities.id })
            .from(schema.universities)
            .where(eq(schema.universities.slug, "lasu"))
            .limit(1);
          if (!university) {
            throw new Error("University 'lasu' not found. Run `npm run db:seed`.");
          }
          await db
            .insert(schema.profiles)
            .values({ userId: user.id, universityId: university.id })
            .onConflictDoNothing();
        },
      },
    },
  },

  plugins: [
    admin({
      roles: {
        user: defaultAc.newRole({ user: [], session: [] }),
        // Regular admins get NO access to Better Auth's built-in admin endpoints;
        // they act only through CampusCycle's audited server actions.
        admin: defaultAc.newRole({ user: [], session: [] }),
        super_admin: adminAc,
      },
      defaultRole: "user",
      adminRoles: ["super_admin"],
      bannedUserMessage:
        "Your account has been suspended. If you think this is a mistake, contact CampusCycle support.",
    }),
    nextCookies(), // must be last: lets server actions set auth cookies
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
