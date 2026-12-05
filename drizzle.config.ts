import { loadEnvConfig } from "@next/env"
import { defineConfig } from "drizzle-kit"

// Load .env.local the same way Next.js does.
loadEnvConfig(process.cwd())

// Schema pushes need Neon's direct (non-pooled) connection.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
if (!url) throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL must be set")

export default defineConfig({
  schema: "./db/schema.ts",
  dialect: "postgresql",
  dbCredentials: { url },
  strict: false,
  verbose: true,
})
