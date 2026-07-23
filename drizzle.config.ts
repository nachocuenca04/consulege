import { defineConfig } from "drizzle-kit";

// `generate` only diffs schema files and doesn't open a connection, so it
// works without a real DATABASE_URL. `migrate`/`push`/`studio` do need one.
//
// Migrations need the session pooler (port 5432) — the transaction pooler
// (6543, what the app uses at runtime) doesn't support the session-level
// locking drizzle-kit's migration runner relies on and just hangs. Prefer
// DIRECT_URL when set; fall back to swapping DATABASE_URL's port as a
// convenience so a bare DATABASE_URL still works for one-off runs.
const databaseUrl =
  process.env.DIRECT_URL ??
  process.env.DATABASE_URL?.replace(":6543/", ":5432/") ??
  "postgres://placeholder";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: databaseUrl,
  },
  // profiles/audit_log/rate_limit_events live in the default `public` schema;
  // `auth` is Supabase-managed and intentionally out of drizzle-kit's view.
  schemaFilter: ["public"],
});
