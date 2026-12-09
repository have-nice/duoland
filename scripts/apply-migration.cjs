#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Applies one migration file to a Postgres database.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node scripts/apply-migration.cjs supabase/migrations/<file>.sql
 *
 * The connection string comes from the environment only and is never printed.
 */
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

async function main() {
  const url = process.env.DATABASE_URL;
  const file = process.argv[2];

  if (!url || !file) {
    console.error("Usage: DATABASE_URL=... node scripts/apply-migration.cjs <file.sql>");
    process.exit(1);
  }

  const sql = fs.readFileSync(path.resolve(file), "utf8");
  const client = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  client.on("error", () => {});

  await client.connect();
  try {
    await client.query("begin");
    await client.query(sql);
    await client.query("commit");
    console.log(`applied  ${path.basename(file)}`);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    console.error(`FAILED  ${path.basename(file)}`);
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
