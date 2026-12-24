import { NextRequest, NextResponse } from "next/server";
import { createSession, clearSession, hasSession } from "@/lib/session";
import { timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "pg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let pool: Pool | null = null;

async function ensureDatabaseSchema() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurado");
  pool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 10000
  });

  const schemaPath = join(process.cwd(), "database", "schema.sql");
  const sql = await readFile(schemaPath, "utf8");
  await pool.query(sql);

  const requiredTables = [
    "app_users", "companies", "contacts", "opportunities", "proposals",
    "contracts", "tasks", "activities", "financial_entries", "audit_logs",
    "productions", "catalog_items", "message_templates"
  ];
  const result = await pool.query<{ table_name: string }>(
    "SELECT table_name FROM unnest($1::text[]) AS table_name WHERE to_regclass('public.' || table_name) IS NOT NULL",
    [requiredTables]
  );
  const present = new Set(result.rows.map((row) => row.table_name));
  const missingTables = requiredTables.filter((table) => !present.has(table));
  if (missingTables.length) {
    throw new Error("Tabelas ausentes após inicialização: " + missingTables.join(", "));
  }
}

export async function POST(req: NextRequest) {
  try {
    const password = process.env.CRM_ADMIN_PASSWORD;
    const secret = process.env.CRM_SESSION_SECRET;
    if (!password || !secret) {
      return NextResponse.json({ error: "Configure CRM_ADMIN_PASSWORD e CRM_SESSION_SECRET na Vercel." }, { status: 503 });
    }

    const body = await req.json();
    const supplied = typeof body.password === "string" ? body.password : "";
    const a = Buffer.from(supplied);
    const b = Buffer.from(password);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
    }

    // Inicialização idempotente: somente ocorre depois da senha administrativa correta.
    await ensureDatabaseSchema();

    const session = createSession();
    const response = NextResponse.json({ ok: true, database: "validated" });
    response.cookies.set(session.name, session.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 60 * 60 * 12
    });
    return response;
  } catch (error) {
    console.error("[DS CRM] Login ou inicialização do banco falhou:", error);
    return NextResponse.json({
      error: "Não foi possível validar o banco. Confira DATABASE_URL, permissões do Neon e os logs da Vercel."
    }, { status: 503 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(clearSession(), "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0
  });
  return response;
}

export async function GET(req: NextRequest) {
  return NextResponse.json({
    authenticated: hasSession(req),
    configured: !!process.env.CRM_ADMIN_PASSWORD && !!process.env.CRM_SESSION_SECRET
  });
}
