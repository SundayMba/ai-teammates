// Also imported by the Trigger.dev chat agent, which runs outside Next.js,
// so this module is not marked "server-only". DATABASE_URL is not public,
// so a browser import fails on the check below anyway.
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import * as schema from "./schema"

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set")
}

// Railway runs a long-lived Node server, so one shared pool is reused across
// requests. DATABASE_URL is Neon's pooled (-pooler) connection string.
const globalForDb = globalThis as unknown as { pgPool?: Pool }

const pool =
  globalForDb.pgPool ?? new Pool({ connectionString: process.env.DATABASE_URL })

// Reuse the pool across hot reloads in development.
if (process.env.NODE_ENV !== "production") globalForDb.pgPool = pool

export const db = drizzle({ client: pool, schema })
