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

export const documentTypes = ["id_card", "course_form", "exam_form", "fees_receipt", "portal_screenshot"] as const;
export type DocumentType = (typeof documentTypes)[number];

export const documentTypeLabels: Record<DocumentType, string> = {
  id_card: "Student ID card + selfie",
  course_form: "Course registration form",
  exam_form: "Exam form / exam docket",
  fees_receipt: "School fees payment page / receipt",
  portal_screenshot: "LASU portal profile screenshot",
};

/** Method 2 options: one school document showing name and matric number. */
export const schoolDocumentTypes = ["course_form", "exam_form", "fees_receipt", "portal_screenshot"] as const;

export const verificationMethodLabel = (type: DocumentType) =>
  type === "id_card" ? "Method 1 · ID card + selfie" : `Method 2 · ${documentTypeLabels[type]}`;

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
  selfiePublicId: z.string().optional().default(""),
}).refine((d) => d.documentType !== "id_card" || d.selfiePublicId, {
  path: ["selfiePublicId"],
  message: "Take a selfie so we can compare it with your ID card",
});
