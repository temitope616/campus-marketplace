import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { studentVerifications } from "@/db/schema";

/** The student's most recent verification request (for showing status / rejection reason). */
export async function getLatestVerification(userId: string) {
  const [row] = await db
    .select({
      status: studentVerifications.status,
      matricNumber: studentVerifications.matricNumber,
      documentType: studentVerifications.documentType,
      reviewNote: studentVerifications.reviewNote,
      createdAt: studentVerifications.createdAt,
      reviewedAt: studentVerifications.reviewedAt,
    })
    .from(studentVerifications)
    .where(eq(studentVerifications.userId, userId))
    .orderBy(desc(studentVerifications.createdAt))
    .limit(1);
  return row ?? null;
}
