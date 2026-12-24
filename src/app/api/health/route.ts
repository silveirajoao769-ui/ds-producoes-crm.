import { NextResponse } from "next/server";
import { Pool } from "pg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let pool: Pool | null = null;

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ status: "not_configured", database: false }, { status: 503 });
  }
  try {
    pool ??= new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 2,
      connectionTimeoutMillis: 5000
    });
    await pool.query("SELECT 1");
    return NextResponse.json({ status: "ok", database: true });
  } catch {
    return NextResponse.json({ status: "error", database: false }, { status: 503 });
  }
}