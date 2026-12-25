import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const r = await db().query("SELECT to_regclass('public.companies') IS NOT NULL AND to_regclass('public.deals') IS NOT NULL AS ok");
    return NextResponse.json({ database: true, schema: r.rows[0].ok });
  } catch { return NextResponse.json({ database: false, schema: false }, { status: 503 }); }
}
