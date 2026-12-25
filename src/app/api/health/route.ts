import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const r = await db().query(`
      SELECT current_database() AS database_name,
        current_schema() AS schema_name,
        to_regclass('public.companies') IS NOT NULL AS companies,
        to_regclass('public.deals') IS NOT NULL AS deals,
        to_regclass('public.activities') IS NOT NULL AS activities,
        to_regclass('public.message_templates') IS NOT NULL AS message_templates
    `);
    const row = r.rows[0];
    const schema = !!row.companies && !!row.deals && !!row.activities && !!row.message_templates;
    return NextResponse.json({ database: true, schema, diagnostic: row }, { status: schema ? 200 : 503 });
  } catch (error) {
    console.error("[DS CRM] Health check failed:", error);
    return NextResponse.json({ database: false, schema: false }, { status: 503 });
  }
}
