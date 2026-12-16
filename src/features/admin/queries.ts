import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories, productImages, products, profiles, reports, studentVerifications, user } from "@/db/schema";
import { privateDocumentUrl } from "@/lib/cloudinary";
import { isCloudinaryConfigured } from "@/lib/env";

export async function getAdminCounts() {
  const [row] = await db.select({
    users: sql<number>`(SELECT count(*)::int FROM "user")`,
    verified: sql<number>`(SELECT count(*)::int FROM profiles WHERE verification_status = 'verified')`,
    pendingVerifications: sql<number>`(SELECT count(*)::int FROM student_verifications WHERE status = 'pending')`,
    pendingListings: sql<number>`(SELECT count(*)::int FROM products WHERE status = 'pending' AND deleted_at IS NULL)`,
    activeListings: sql<number>`(SELECT count(*)::int FROM products WHERE status = 'active' AND deleted_at IS NULL)`,
    soldListings: sql<number>`(SELECT count(*)::int FROM products WHERE status = 'sold')`,
    openReports: sql<number>`(SELECT count(*)::int FROM reports WHERE status = 'open')`,
  }).from(sql`(SELECT 1) AS one`);
  return row;
}

export async function getPendingVerifications() {
  const rows = await db
    .select({
      id: studentVerifications.id,
      matricNumber: studentVerifications.matricNumber,
      documentType: studentVerifications.documentType,
      documentPublicId: studentVerifications.documentPublicId,
      selfiePublicId: studentVerifications.selfiePublicId,
      signupSelfiePublicId: profiles.signupSelfiePublicId,
      whatsappNumber: profiles.whatsappNumber,
      createdAt: studentVerifications.createdAt,
      userName: user.name,
      userEmail: user.email,
      department: profiles.department,
      studentStatus: profiles.studentStatus,
    })
    .from(studentVerifications)
    .innerJoin(user, eq(user.id, studentVerifications.userId))
    .leftJoin(profiles, eq(profiles.userId, studentVerifications.userId))
    .where(eq(studentVerifications.status, "pending"))
    .orderBy(asc(studentVerifications.createdAt));

  const canSign = isCloudinaryConfigured();
  // Signed links expire after 10 minutes, so documents can't be shared around.
  return rows.map(({ documentPublicId, selfiePublicId, signupSelfiePublicId, ...r }) => ({
    ...r,
    documentUrl: canSign ? privateDocumentUrl(documentPublicId) : null,
    selfieUrl: canSign && selfiePublicId ? privateDocumentUrl(selfiePublicId) : null,
    signupSelfieUrl: canSign && signupSelfiePublicId ? privateDocumentUrl(signupSelfiePublicId) : null,
  }));
}

export async function getPendingListings() {
  return db
    .select({
      id: products.id,
      title: products.title,
      description: products.description,
      price: products.price,
      condition: products.condition,
      createdAt: products.createdAt,
      categoryName: categories.name,
      sellerName: user.name,
      sellerEmail: user.email,
      sellerVerified: sql<boolean>`${profiles.verificationStatus} = 'verified'`,
      images: sql<string[]>`COALESCE((
        SELECT array_agg(pi.public_id ORDER BY pi.position) FROM ${productImages} pi WHERE pi.product_id = ${products.id}
      ), '{}')`,
      reportCount: sql<number>`(SELECT count(*)::int FROM ${reports} r WHERE r.product_id = ${products.id})`,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .innerJoin(user, eq(user.id, products.sellerId))
    .leftJoin(profiles, eq(profiles.userId, products.sellerId))
    .where(and(eq(products.status, "pending"), isNull(products.deletedAt)))
    .orderBy(asc(products.createdAt));
}

/** Everyone who signed up, newest first, with WhatsApp, face photo and verification method. */
export async function getSignups(limit = 1000) {
  const latest = sql<{ type: string; status: string } | null>`(
    SELECT json_build_object('type', sv.document_type, 'status', sv.status)
    FROM student_verifications sv
    WHERE sv.user_id = "user"."id"
    ORDER BY sv.created_at DESC
    LIMIT 1
  )`;
  const rows = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      whatsappNumber: profiles.whatsappNumber,
      phone: profiles.phone,
      department: profiles.department,
      studentStatus: profiles.studentStatus,
      verificationStatus: profiles.verificationStatus,
      signupSelfiePublicId: profiles.signupSelfiePublicId,
      latest,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .orderBy(desc(user.createdAt))
    .limit(limit);

  const canSign = isCloudinaryConfigured();
  return rows.map(({ signupSelfiePublicId, latest: l, ...r }) => ({
    ...r,
    method: (l?.type ?? null) as (typeof studentVerifications.$inferSelect)["documentType"] | null,
    requestStatus: (l?.status ?? null) as (typeof studentVerifications.$inferSelect)["status"] | null,
    faceUrl: canSign && signupSelfiePublicId ? privateDocumentUrl(signupSelfiePublicId, 30 * 60) : null,
  }));
}

/** All listings that are still on the site (any status except deleted), newest first, for admin management. */
export async function getAllListingsForAdmin(search = "", limit = 60) {
  const q = search.trim();
  return db
    .select({
      id: products.id,
      title: products.title,
      price: products.price,
      status: products.status,
      createdAt: products.createdAt,
      sellerName: user.name,
      sellerEmail: user.email,
      cover: sql<string | null>`(SELECT pi.public_id FROM product_images pi WHERE pi.product_id = "products"."id" ORDER BY pi.position LIMIT 1)`,
    })
    .from(products)
    .innerJoin(user, eq(user.id, products.sellerId))
    .where(
      and(
        isNull(products.deletedAt),
        sql`"products"."status" <> 'removed'`,
        q ? sql`("products"."title" ILIKE ${"%" + q + "%"} OR "user"."email" ILIKE ${"%" + q + "%"} OR "user"."name" ILIKE ${"%" + q + "%"})` : undefined
      )
    )
    .orderBy(desc(products.createdAt))
    .limit(limit);
}
