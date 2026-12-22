/**
 * Universities, campus locations, student profiles and verification requests.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import {
  studentStatus,
  verificationDocumentType,
  verificationRequestStatus,
  verificationStatus,
} from "./enums";

export const universities = pgTable("universities", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  shortName: text().notNull(),
  slug: text().notNull().unique(),
  /** Optional: emails on these domains are auto-verified as students. */
  emailDomains: text().array().notNull().default(sql`'{}'::text[]`),
  isActive: boolean().notNull().default(true),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** Admin-managed list of places to meet / where items are (on or around campus). */
export const campusLocations = pgTable(
  "campus_locations",
  {
    id: uuid().primaryKey().defaultRandom(),
    universityId: uuid()
      .notNull()
      .references(() => universities.id, { onDelete: "cascade" }),
    name: text().notNull(),
    sortOrder: integer().notNull().default(0),
    isActive: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex().on(t.universityId, t.name)]
);

/**
 * Marketplace profile — exactly one per auth user (same id).
 * `phone` and `matricNumber` are private: never selected in public queries.
 */
export const profiles = pgTable(
  "profiles",
  {
    userId: text()
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    universityId: uuid()
      .notNull()
      .references(() => universities.id),
    studentStatus: studentStatus().notNull().default("undergraduate"),
    department: text(),
    phone: text(),
    /** Seller allows WhatsApp contact on listings where they enable it. */
    whatsappEnabled: boolean().notNull().default(false),
    /** WhatsApp number given at sign-up (private; shown to admins only). */
    whatsappNumber: text(),
    /** Hostel / home address given at sign-up (hostel, room, landmark). Sent to Chowdeck riders as directions. */
    address: text(),
    /** Street or area Chowdeck can find on a map, e.g. "Iba Road, Ojo". Hostel names alone can't be found. */
    deliveryArea: text(),
    /** Optional GPS pin from "Use my current location". Used instead of the area when present. */
    addressLat: doublePrecision(),
    addressLng: doublePrecision(),
    /** Face photo taken at sign-up. PRIVATE Cloudinary upload, viewed by admins via signed URL. */
    signupSelfiePublicId: text(),
    /** Set only when an admin approves a verification request. */
    matricNumber: text().unique(),
    verificationStatus: verificationStatus().notNull().default("unverified"),
    verifiedAt: timestamp({ withTimezone: true }),
    emailNotifications: boolean().notNull().default(true),
    /** Bank account for withdrawals (verified with Paystack). */
    payoutBankCode: text(),
    payoutBankName: text(),
    payoutAccountNumber: text(),
    payoutAccountName: text(),
    payoutRecipientCode: text(),
    deletionRequestedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index().on(t.verificationStatus), index().on(t.universityId)]
);

export const studentVerifications = pgTable(
  "student_verifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    matricNumber: text().notNull(),
    documentType: verificationDocumentType().notNull(),
    /** Cloudinary public_id of a PRIVATE (authenticated) upload. Viewed via signed URL only. */
    documentPublicId: text().notNull(),
    /** ID card method only: a selfie the admin compares with the face on the card. PRIVATE upload. */
    selfiePublicId: text(),
    status: verificationRequestStatus().notNull().default("pending"),
    reviewNote: text(),
    reviewedBy: text().references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.status, t.createdAt),
    index().on(t.userId),
    // A student can have at most one request waiting for review.
    uniqueIndex("student_verifications_one_pending_per_user")
      .on(t.userId)
      .where(sql`${t.status} = 'pending'`),
  ]
);
