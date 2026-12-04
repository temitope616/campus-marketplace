import { defineConfig } from "drizzle-kit";

// Load .env.local for CLI commands (Node's built-in loader; no dotenv needed).
try {
  process.loadEnvFile(".env.local");
} catch {
  // File missing — rely on real environment variables (e.g. in CI).
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  casing: "snake_case",
  // Migrations prefer Neon's direct (unpooled) connection when provided.
  dbCredentials: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "",
  },
  strict: true,
  verbose: true,
});
