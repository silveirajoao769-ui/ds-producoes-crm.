import { NextResponse } from "next/server";
import { Pool } from "pg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let pool: Pool | null = null;
const requiredTables = ["companies","contacts","deals","proposals","contracts","productions","service_catalog","message_templates","activities","finance_entries"];

export async function GET() {
  if (!process.env.DATABASE_URL) return NextResponse.json({ status: "not_configured", database: false, schema: false }, { status: 503 });
  try {
    pool ??= new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 2, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000 });
    await pool.query("SELECT 1");
    const result = await pool.query<{ table_name: string }>(
      "SELECT name AS table_name FROM unnest($1::text[]) AS name WHERE to_regclass('public.' || name) IS NOT NULL",
      [requiredTables]
    );
    const present = new Set(result.rows.map(row => row.table_name));
    const missingTables = requiredTables.filter(name => !present.has(name));
    const ready = missingTables.length === 0;
    return NextResponse.json({ status: ready ? "ok" : "schema_missing", database: true, schema: ready, missingTables }, { status: ready ? 200 : 503 });
  } catch (error) {
    console.error("[DS CRM] Health check falhou:", error);
    return NextResponse.json({ status: "error", database: false, schema: false }, { status: 503 });
  }
}
