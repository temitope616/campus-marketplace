/**
 * Data Access Layer: the ONE place that decides who the current user is and
 * what they are allowed to do. Pages and server actions call these helpers;
 * they never read cookies or roles themselves.
 *
 * With Cache Components, anything that calls these must render inside <Suspense>
 * (route-level loading.tsx files provide that boundary for pages).
 */
import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { auth } from "./auth";

export type Role = "user" | "admin" | "super_admin";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: Role;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  profile: {
    verificationStatus: "unverified" | "pending" | "verified" | "rejected";
    studentStatus: "undergraduate" | "postgraduate" | "alumni";
    department: string | null;
    phone: string | null;
    whatsappNumber: string | null;
    address: string | null;
    deliveryArea: string | null;
    addressLat: number | null;
    addressLng: number | null;
    whatsappEnabled: boolean;
    emailNotifications: boolean;
    deletionRequestedAt: Date | null;
  };
};

/** Raw Better Auth session for this request (deduplicated per request). */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** The signed-in user with their profile, or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getSession();
  if (!session) return null;

  const [profile] = await db
    .select({
      verificationStatus: profiles.verificationStatus,
      studentStatus: profiles.studentStatus,
      department: profiles.department,
      phone: profiles.phone,
      whatsappNumber: profiles.whatsappNumber,
      address: profiles.address,
      deliveryArea: profiles.deliveryArea,
      addressLat: profiles.addressLat,
      addressLng: profiles.addressLng,
      whatsappEnabled: profiles.whatsappEnabled,
      emailNotifications: profiles.emailNotifications,
      deletionRequestedAt: profiles.deletionRequestedAt,
    })
    .from(profiles)
    .where(eq(profiles.userId, session.user.id));

  if (!profile) return null; // should not happen: a profile is created with every account

  const role = (["admin", "super_admin"].includes(session.user.role ?? "") ? session.user.role : "user") as Role;

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    emailVerified: session.user.emailVerified,
    image: session.user.image ?? null,
    role,
    isAdmin: role === "admin" || role === "super_admin",
    isSuperAdmin: role === "super_admin",
    profile,
  };
});

/** Pages: require a signed-in user, otherwise send them to log in. */
export async function requireUser(nextPath?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
  }
  return user;
}

/** Pages: require a verified student (for publishing listings). */
export async function requireVerifiedStudent(nextPath?: string): Promise<CurrentUser> {
  const user = await requireUser(nextPath);
  if (user.profile.verificationStatus !== "verified") {
    redirect("/dashboard/profile?verify=required");
  }
  return user;
}

/** Pages: admins only. Non-admins get a 404 so the admin area isn't advertised. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser("/admin");
  if (!user.isAdmin) notFound();
  return user;
}

export async function requireSuperAdmin(): Promise<CurrentUser> {
  const user = await requireAdmin();
  if (!user.isSuperAdmin) notFound();
  return user;
}

/**
 * Server actions: same checks, but returning a result instead of redirecting,
 * so the form can show a message.
 */
export type ActionGuard =
  | { ok: true; user: CurrentUser }
  | { ok: false; error: string };

export async function guardAction(
  level: "user" | "verified-student" | "admin" | "super-admin" = "user"
): Promise<ActionGuard> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Please log in to continue." };
  if (level === "verified-student" && user.profile.verificationStatus !== "verified") {
    return { ok: false, error: "Verify your student status first (Dashboard → Profile)." };
  }
  if (level === "admin" && !user.isAdmin) return { ok: false, error: "You don't have permission to do that." };
  if (level === "super-admin" && !user.isSuperAdmin) {
    return { ok: false, error: "Only the super administrator can do that." };
  }
  return { ok: true, user };
}
