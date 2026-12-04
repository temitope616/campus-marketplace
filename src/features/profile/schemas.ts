import { z } from "zod";
import { optionalNigerianPhone, studentStatuses } from "@/features/auth/schemas";

export const profileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your full name")
      .max(80, "Name is too long")
      .regex(/^[\p{L}\p{M}' .-]+$/u, "Use letters only"),
    phone: optionalNigerianPhone,
    department: z.string().trim().max(100, "Department name is too long"),
    studentStatus: z.enum(studentStatuses, "Choose your student status"),
    whatsappEnabled: z.literal("on").optional(),
  })
  .refine((d) => !d.whatsappEnabled || d.phone, {
    path: ["phone"],
    message: "Add a phone number to allow WhatsApp contact",
  });

export const documentTypes = ["id_card", "course_form", "fees_receipt"] as const;

export const documentTypeLabels: Record<(typeof documentTypes)[number], string> = {
  id_card: "LASU student ID card",
  course_form: "Course registration form",
  fees_receipt: "School fees receipt",
};

export const verificationSchema = z.object({
  matricNumber: z
    .string()
    .trim()
    .toUpperCase()
    .min(5, "Enter your full matric number")
    .max(20, "Matric number is too long")
    .regex(/^[A-Z0-9/-]+$/, "Use only letters, numbers, / and -"),
  documentType: z.enum(documentTypes, "Choose the document you're uploading"),
  documentPublicId: z.string().min(1, "Upload a photo of your document"),
});
