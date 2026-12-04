import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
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
  return rows.map(({ documentPublicId, ...r }) => ({
    ...r,
    documentUrl: canSign ? privateDocumentUrl(documentPublicId) : null,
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
