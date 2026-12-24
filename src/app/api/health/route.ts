import { NextResponse } from "next/server";
import { Pool } from "pg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let pool: Pool | null = null;

const requiredTables = [
  "app_users",
  "companies",
  "contacts",
  "opportunities",
  "proposals",
  "contracts",
  "tasks",
  "activities",
  "financial_entries",
  "audit_logs",
  "productions",
  "catalog_items",
  "message_templates"
];

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { status: "not_configured", database: false, schema: false },
      { status: 503 }
    );
  }

  try {
    pool ??= new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 2,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 10000
    });

    await pool.query("SELECT 1");
    const result = await pool.query<{ table_name: string }>(
      "SELECT table_name FROM unnest($1::text[]) AS table_name WHERE to_regclass('public.' || table_name) IS NOT NULL",
      [requiredTables]
    );
    const present = new Set(result.rows.map((row) => row.table_name));
    const missingTables = requiredTables.filter((table) => !present.has(table));
    const schemaReady = missingTables.length === 0;

    return NextResponse.json({
      status: schemaReady ? "ok" : "schema_missing",
      database: true,
      schema: schemaReady,
      missingTables
    }, { status: schemaReady ? 200 : 503 });
  } catch {
    return NextResponse.json(
      { status: "error", database: false, schema: false },
      { status: 503 }
    );
  }
}
