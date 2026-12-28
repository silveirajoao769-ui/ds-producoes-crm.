import { NextRequest, NextResponse } from "next/server";
import { createSession, clearSession, hasSession } from "@/lib/session";
import { timingSafeEqual } from "node:crypto";
import { Pool } from "pg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let pool: Pool | null = null;
const requiredTables = ["companies","contacts","deals","proposals","contracts","productions","service_catalog","message_templates","activities","finance_entries"];

async function validateExistingDatabase() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurado");
  pool ??= new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 1, connectionTimeoutMillis: 8000, idleTimeoutMillis: 10000 });
  await pool.query("SELECT 1");
  const result = await pool.query<{ table_name: string }>(
    "SELECT name AS table_name FROM unnest($1::text[]) AS name WHERE to_regclass('public.' || name) IS NOT NULL",
    [requiredTables]
  );
  const present = new Set(result.rows.map(row => row.table_name));
  const missing = requiredTables.filter(name => !present.has(name));
  if (missing.length) throw new Error("Tabelas ausentes: " + missing.join(", "));
}

export async function POST(req: NextRequest) {
  try {
    const password = process.env.CRM_ADMIN_PASSWORD;
    const secret = process.env.CRM_SESSION_SECRET;
    if (!password || !secret) return NextResponse.json({ error: "Configure as variáveis de sessão na Vercel." }, { status: 503 });
    const body = await req.json();
    const supplied = typeof body.password === "string" ? body.password : "";
    const a = Buffer.from(supplied), b = Buffer.from(password);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });

    // Valida o banco legado existente; não executa schema.sql nem cria estruturas paralelas.
    await validateExistingDatabase();
    const session = createSession();
    const response = NextResponse.json({ ok: true, database: "validated" });
    response.cookies.set(session.name, session.value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 180 });
    return response;
  } catch (error) {
    console.error("[DS CRM] Login/validação falhou:", error);
    return NextResponse.json({ error: "Não foi possível validar a conexão com o banco." }, { status: 503 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(clearSession(), "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
  return response;
}

export async function GET(req: NextRequest) {
  return NextResponse.json({ authenticated: hasSession(req), configured: !!process.env.CRM_ADMIN_PASSWORD && !!process.env.CRM_SESSION_SECRET });
}
