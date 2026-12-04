import "server-only";
import { APIError } from "better-auth/api";

/** Turn Better Auth errors into messages students understand. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof APIError) {
    const code = (error.body as { code?: string } | undefined)?.code ?? "";
    switch (code) {
      case "INVALID_EMAIL_OR_PASSWORD":
        return "That email and password don't match. Check them and try again.";
      case "EMAIL_NOT_VERIFIED":
        return "Please confirm your email first. We've sent you a new confirmation link.";
      case "BANNED_USER":
        return error.message || "Your account has been suspended. Contact CampusCycle support.";
      case "USER_ALREADY_EXISTS":
      case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
        return "An account with this email already exists. Try logging in instead.";
      case "INVALID_TOKEN":
        return "This link is invalid or has expired. Please request a new one.";
      case "INVALID_PASSWORD":
        return "Your current password is incorrect.";
      case "PASSWORD_TOO_SHORT":
        return "Your password is too short.";
      case "PASSWORD_TOO_LONG":
        return "Your password is too long.";
    }
    if (error.statusCode === 429) return "Too many attempts. Please wait a few minutes and try again.";
  }
  console.error("Unexpected auth error:", error);
  return "Something went wrong. Please try again.";
}

export function isEmailNotVerified(error: unknown): boolean {
  return error instanceof APIError && (error.body as { code?: string } | undefined)?.code === "EMAIL_NOT_VERIFIED";
}
