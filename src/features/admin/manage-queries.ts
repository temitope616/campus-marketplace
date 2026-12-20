import "server-only";
import { aliasedTable, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { privateDocumentUrl } from "@/lib/cloudinary";
import { isCloudinaryConfigured } from "@/lib/env";
import { adminAuditLogs, commissions, payments, products, profiles, reports, user, withdrawals } from "@/db/schema";

export async function searchUsers(q?: string) {
  const term = q?.trim();
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      banned: user.banned,
      banExpires: user.banExpires,
      banReason: user.banReason,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      verification: profiles.verificationStatus,
      whatsapp: profiles.whatsappNumber,
      address: profiles.address,
      department: profiles.department,
      studentStatus: profiles.studentStatus,
      matricNumber: profiles.matricNumber,
      signupSelfiePublicId: profiles.signupSelfiePublicId,
      listings: sql<number>`(SELECT count(*)::int FROM products p WHERE p.seller_id = ${user.id} AND p.deleted_at IS NULL)`,
      balance: sql<number>`COALESCE((SELECT balance_kobo FROM wallets w WHERE w.user_id = ${user.id}), 0)::int`,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(
      term
        ? or(ilike(user.name, `%${term}%`), ilike(user.email, `%${term}%`), ilike(profiles.whatsappNumber, `%${term}%`), ilike(profiles.matricNumber, `%${term}%`))
        : undefined
    )
    .orderBy(desc(user.createdAt))
    .limit(200)
    .then((rows) =>
      rows.map(({ signupSelfiePublicId, ...r }) => ({
        ...r,
        faceUrl: isCloudinaryConfigured() && signupSelfiePublicId ? privateDocumentUrl(signupSelfiePublicId) : null,
      }))
    );
}

const reporter = aliasedTable(user, "reporter");
const reported = aliasedTable(user, "reported");

export async function getReports(status: "open" | "closed") {
  return db
    .select({
      id: reports.id,
      reason: reports.reason,
      details: reports.details,
      status: reports.status,
      resolutionNote: reports.resolutionNote,
      createdAt: reports.createdAt,
      productId: reports.productId,
      productTitle: products.title,
      productStatus: products.status,
      reporterName: reporter.name,
      reportedName: reported.name,
      reportedId: reports.reportedUserId,
    })
    .from(reports)
    .leftJoin(products, eq(products.id, reports.productId))
    .leftJoin(reporter, eq(reporter.id, reports.reporterId))
    .leftJoin(reported, eq(reported.id, reports.reportedUserId))
    .where(status === "open" ? sql`${reports.status} IN ('open','reviewing')` : sql`${reports.status} IN ('resolved','dismissed')`)
    .orderBy(desc(reports.createdAt))
    .limit(100);
}

export async function getRevenue() {
  const [totals] = await db
    .select({
      commission: sql<number>`COALESCE(SUM(${commissions.amountKobo}), 0)::int`,
      delivery: sql<number>`COALESCE(SUM(${commissions.deliveryEarningKobo}), 0)::int`,
      orders: sql<number>`count(*)::int`,
      last30: sql<number>`COALESCE(SUM(${commissions.amountKobo} + ${commissions.deliveryEarningKobo}) FILTER (WHERE ${commissions.createdAt} > now() - interval '30 days'), 0)::int`,
    })
    .from(commissions);
  const [featured] = await db.execute<{ total: number; last30: number; count: number }>(sql`
    SELECT COALESCE(SUM(amount_kobo), 0)::int AS total,
           COALESCE(SUM(amount_kobo) FILTER (WHERE paid_at > now() - interval '30 days'), 0)::int AS last30,
           count(*)::int AS count
    FROM payments WHERE purpose = 'featured_listing' AND status = 'success'
  `);
  const [flows] = await db.execute<{ escrow: number; wallets: number; deposits: number; withdrawn: number; gmv: number }>(sql`
    SELECT
      COALESCE((SELECT SUM(amount_kobo) FROM transactions WHERE status IN ('paid','disputed')), 0)::int AS escrow,
      COALESCE((SELECT SUM(balance_kobo) FROM wallets), 0)::int AS wallets,
      COALESCE((SELECT SUM(wallet_credit_kobo) FROM payments WHERE purpose = 'wallet_deposit' AND status = 'success'), 0)::int AS deposits,
      COALESCE((SELECT SUM(amount_kobo) FROM withdrawals WHERE status = 'success'), 0)::int AS withdrawn,
      COALESCE((SELECT SUM(amount_kobo) FROM transactions WHERE status = 'completed'), 0)::int AS gmv
  `);
  const monthly = await db.execute<{ month: string; earned: number }>(sql`
    SELECT to_char(m, 'Mon YYYY') AS month, SUM(earned)::int AS earned
    FROM (
      SELECT date_trunc('month', created_at) AS m, amount_kobo + delivery_earning_kobo AS earned
      FROM commissions WHERE created_at > now() - interval '6 months'
      UNION ALL
      SELECT date_trunc('month', paid_at), amount_kobo
      FROM payments WHERE purpose = 'featured_listing' AND status = 'success' AND paid_at > now() - interval '6 months'
    ) e
    GROUP BY m
    ORDER BY m
  `);
  return { totals: { ...totals, featured: featured.total, featuredCount: featured.count, last30: totals.last30 + featured.last30 }, flows, monthly };
}

export async function getWithdrawalsForAdmin() {
  return db
    .select({
      id: withdrawals.id,
      amountKobo: withdrawals.amountKobo,
      status: withdrawals.status,
      bankName: withdrawals.bankName,
      accountNumber: withdrawals.accountNumber,
      accountName: withdrawals.accountName,
      failureReason: withdrawals.failureReason,
      createdAt: withdrawals.createdAt,
      userName: user.name,
      userEmail: user.email,
    })
    .from(withdrawals)
    .innerJoin(user, eq(user.id, withdrawals.userId))
    .orderBy(sql`CASE WHEN ${withdrawals.status} = 'pending' THEN 0 ELSE 1 END`, desc(withdrawals.createdAt))
    .limit(100);
}

export async function getAuditLog() {
  return db.select().from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(150);
}

export async function getRecentDeposits() {
  return db
    .select({ reference: payments.reference, amount: payments.walletCreditKobo, status: payments.status, createdAt: payments.createdAt, email: user.email })
    .from(payments)
    .innerJoin(user, eq(user.id, payments.userId))
    .where(eq(payments.purpose, "wallet_deposit"))
    .orderBy(desc(payments.createdAt))
    .limit(30);
}
