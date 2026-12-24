import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { hasSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Entity = "companies" | "contacts" | "opportunities" | "proposals" | "contracts" | "productions" | "catalog_items" | "message_templates" | "tasks" | "activities" | "financial_entries";
const fields: Record<Entity, string[]> = {
  companies: ["name","legal_name","tax_id","email","phone","website","industry","address","notes","status"],
  contacts: ["company_id","name","email","phone","position","is_primary","notes"],
  opportunities: ["company_id","contact_id","title","description","stage","value_cents","probability","expected_close_date","lost_reason"],
  proposals: ["opportunity_id","company_id","code","title","amount_cents","status","valid_until","document_url","notes"],
  contracts: ["proposal_id","company_id","title","amount_cents","status","starts_on","ends_on","document_url","notes"],
  productions: ["title","company_id","contact_id","production_type","status","scheduled_at","delivery_date","budget_cents","team_notes"],
  catalog_items: ["name","category","description","price_cents","duration_minutes","status"],
  message_templates: ["title","category","channel","body","status"],
  tasks: ["title","description","status","priority","due_at","company_id","opportunity_id"],
  activities: ["kind","subject","body","happened_at","company_id","contact_id","opportunity_id"],
  financial_entries: ["kind","description","amount_cents","status","due_date","paid_at","company_id","contract_id","category","notes"]
};
const required: Record<Entity, string[]> = {
  companies:["name"], contacts:["name"], opportunities:["title"], proposals:["title"], contracts:["title"], productions:["title"], catalog_items:["name"], message_templates:["title","body"], tasks:["title"], activities:["kind","subject"], financial_entries:["kind","description","amount_cents"]
};
let pool: Pool | null = null;
function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_NOT_CONFIGURED");
  pool ??= new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 3, connectionTimeoutMillis: 5000 });
  return pool;
}
function authorized(req: NextRequest) { return hasSession(req); }
function entityFrom(req: NextRequest): Entity | null {
  const raw = req.nextUrl.searchParams.get("entity") || "";
  return Object.hasOwn(fields, raw) ? raw as Entity : null;
}
function fail(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "DATABASE_NOT_CONFIGURED") return NextResponse.json({error:"Banco de dados não configurado."},{status:503});
  return NextResponse.json({error:"Não foi possível concluir a operação."},{status:500});
}
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({error:"Acesso não autorizado."},{status:401});
  const entity = entityFrom(req);
  if (!entity) return NextResponse.json({error:"Módulo inválido."},{status:400});
  try {
    const result = await db().query(`SELECT * FROM ${entity} ORDER BY created_at DESC LIMIT 500`);
    return NextResponse.json({data:result.rows});
  } catch (error) { return fail(error); }
}
export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({error:"Acesso não autorizado."},{status:401});
  const entity = entityFrom(req);
  if (!entity) return NextResponse.json({error:"Módulo inválido."},{status:400});
  try {
    const body: unknown = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({error:"Dados inválidos."},{status:400});
    const input = body as Record<string, unknown>;
    const keys = Object.keys(input);
    if (keys.some(k => !fields[entity].includes(k)) || required[entity].some(k => input[k] === undefined || input[k] === null || input[k] === "")) return NextResponse.json({error:"Campos inválidos ou obrigatórios ausentes."},{status:400});
    const values = keys.map(k => input[k]);
    const columns = keys.map(k => `"${k}"`).join(",");
    const params = keys.map((_,i)=>`$${i+1}`).join(",");
    const result = await db().query(`INSERT INTO ${entity} (${columns}) VALUES (${params}) RETURNING *`,values);
    return NextResponse.json({data:result.rows[0]},{status:201});
  } catch (error) { return fail(error); }
}
export async function PATCH(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({error:"Acesso não autorizado."},{status:401});
  const entity = entityFrom(req);
  const id = req.nextUrl.searchParams.get("id");
  if (!entity || !id) return NextResponse.json({error:"Módulo ou ID inválido."},{status:400});
  try {
    const body: unknown = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({error:"Dados inválidos."},{status:400});
    const input = body as Record<string, unknown>;
    const keys = Object.keys(input);
    if (!keys.length || keys.some(k => !fields[entity].includes(k))) return NextResponse.json({error:"Campos inválidos."},{status:400});
    const values = [...keys.map(k=>input[k]),id];
    const set = keys.map((k,i)=>`"${k}" = $${i+1}`).join(",");
    const timestampUpdate = entity === "activities" ? "" : ", updated_at = NOW()";
    const result = await db().query(`UPDATE ${entity} SET ${set}${timestampUpdate} WHERE id = $${values.length} RETURNING *`,values);
    if (!result.rowCount) return NextResponse.json({error:"Registro não encontrado."},{status:404});
    return NextResponse.json({data:result.rows[0]});
  } catch (error) { return fail(error); }
}
export async function DELETE(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({error:"Acesso não autorizado."},{status:401});
  const entity = entityFrom(req);
  const id = req.nextUrl.searchParams.get("id");
  if (!entity || !id) return NextResponse.json({error:"Módulo ou ID inválido."},{status:400});
  try {
    const result = await db().query(`DELETE FROM ${entity} WHERE id = $1 RETURNING id`,[id]);
    if (!result.rowCount) return NextResponse.json({error:"Registro não encontrado."},{status:404});
    return NextResponse.json({deleted:true});
  } catch (error) { return fail(error); }
}
