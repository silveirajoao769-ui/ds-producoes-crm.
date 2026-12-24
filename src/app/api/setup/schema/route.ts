import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "pg";
import { hasSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let pool: Pool | null = null;

export async function POST(req: NextRequest) {
  if (!hasSession(req)) {
    return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Configure DATABASE_URL na Vercel." }, { status: 503 });
  }

  try {
    pool ??= new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 1,
      connectionTimeoutMillis: 8000,
      idleTimeoutMillis: 10000
    });

    // O schema é incluído explicitamente no bundle da função pela configuração do Next.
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
      return NextResponse.json(
        { ok: false, error: "O schema foi executado, mas ainda faltam tabelas.", missingTables },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, message: "Banco preparado e validado.", tables: requiredTables.length });
  } catch (error) {
    console.error("[DS CRM] Falha ao preparar schema:", error);
    return NextResponse.json(
      { error: "Falha ao preparar o banco. Consulte os logs da função para identificar a causa." },
      { status: 500 }
    );
  }
}
