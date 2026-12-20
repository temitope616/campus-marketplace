/**
 * Validation rules for authentication and profile forms.
 * Used on the SERVER (source of truth). Forms also use matching HTML attributes
 * (required, minLength…) for instant feedback, but those are only a convenience.
 */
import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter your email address")
  .max(254, "Email is too long")
  .pipe(z.email("Enter a valid email address"));

export const passwordRule = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/\d/, "Include at least one number");

/** Nigerian mobile numbers: 0803…, 234803…, +234803… → stored as +234803… */
export const nigerianPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => /^(?:\+?234|0)[789][01]\d{8}$/.test(v), "Enter a valid Nigerian phone number, e.g. 08031234567")
  .transform((v) => "+234" + v.replace(/^(?:\+?234|0)/, ""));

/** Optional phone: empty → null, otherwise must be a valid Nigerian number (with a clear message). */
export const optionalNigerianPhone = z
  .string()
  .optional()
  .default("")
  .transform((raw, ctx) => {
    const v = raw.trim().replace(/[\s()-]/g, "");
    if (!v) return null;
    if (!/^(?:\+?234|0)[789][01]\d{8}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "Enter a valid Nigerian phone number, e.g. 08031234567" });
      return z.NEVER;
    }
    return "+234" + v.replace(/^(?:\+?234|0)/, "");
  });

const fullName = z
  .string()
  .trim()
  .min(2, "Enter your full name")
  .max(80, "Name is too long")
  .regex(/^[\p{L}\p{M}' .-]+$/u, "Use letters only");

/** Where deliveries go (hostel/room/street + landmark, around Ojo campus). Required at sign-up. */
export const addressRule = z
  .string("Enter your address")
  .trim()
  .min(10, "Enter your full address: hostel or street, room and a landmark")
  .max(300, "Address is too long");

export const studentStatuses = ["undergraduate", "postgraduate", "alumni"] as const;

export const registerSchema = z.object({
  name: fullName,
  email,
  password: passwordRule,
  whatsapp: z
    .string("Enter your WhatsApp number")
    .trim()
    .min(1, "Enter your WhatsApp number")
    .pipe(nigerianPhone),
  address: addressRule,
  studentStatus: z.enum(studentStatuses, "Choose your student status"),
  department: z.string().trim().max(100, "Department name is too long").optional().default(""),
  acceptTerms: z.literal("on", "You must accept the terms to continue"),
});

/** Sign-up face photo: compressed in the browser to a small JPEG. */
export const SELFIE_MAX_BYTES = 700 * 1024;

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password").max(128),
  next: z.string().optional(),
});

export const emailOnlySchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, "This reset link is invalid"),
    password: passwordRule,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordRule,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match",
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password different from your current one",
  });

/** Only allow redirects to paths on this site (prevents open-redirect attacks). */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
