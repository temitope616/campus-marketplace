import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Handles /api/auth/* — email verification links, password reset links, session endpoints.
export const { GET, POST } = toNextJsHandler(auth);
