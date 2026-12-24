import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { hasSession } from "@/lib/session";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let pool: Pool | null = null;
export async function POST(req: NextRequest) {
  if (!hasSession(req)) return NextResponse.json({error:"Acesso não autorizado."},{status:401});
  if (!process.env.DATABASE_URL) return NextResponse.json({error:"Configure DATABASE_URL na Vercel."},{status:503});
  try {
    pool ??= new Pool({connectionString:process.env.DATABASE_URL,ssl:{rejectUnauthorized:false},max:1,connectionTimeoutMillis:8000});
    const sql = await readFile(new URL("../../../../../database/schema.sql", import.meta.url),"utf8");
    await pool.query(sql);
    return NextResponse.json({ok:true,message:"Estrutura do CRM criada/verificada com sucesso."});
  } catch {
    return NextResponse.json({error:"Falha ao preparar o banco. Verifique a conexão e as permissões do PostgreSQL."},{status:500});
  }
}
