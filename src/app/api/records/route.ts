import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasSession } from "@/lib/session";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Mapa: nome na tela -> coluna que já existe no banco
type Map = { table: string; cols: Record<string,string>; read?: Record<string,string>; where?: string; fixed?: Record<string,string> };
const same = (...k: string[]) => Object.fromEntries(k.map(x => [x, x]));
const E: Record<string, Map> = {
  companies: { table: "companies", cols: { name:"trade_name", legal_name:"legal_name", tax_id:"cnpj", email:"email", phone:"whatsapp", website:"website", status:"status", notes:"notes" }, read: { name:"COALESCE(NULLIF(trade_name,''),legal_name)", phone:"COALESCE(NULLIF(whatsapp,''),phone)" } },
  contacts: { table: "contacts", cols: { ...same("company_id","name","email","notes"), phone:"whatsapp", position:"role" }, read: { phone:"COALESCE(NULLIF(whatsapp,''),phone)" } },
  opportunities: { table: "deals", cols: { ...same("company_id","title","stage","probability"), description:"notes", value_cents:"value", expected_close_date:"expected_close" } },
  proposals: { table: "proposals", cols: { ...same("company_id","code","title","status","valid_until"), opportunity_id:"deal_id", amount_cents:"amount", notes:"content" } },
  contracts: { table: "contracts", cols: { ...same("company_id","proposal_id","title","status","document_url","notes"), amount_cents:"amount", starts_on:"start_date", ends_on:"end_date" } },
  productions: { table: "productions", cols: { ...same("company_id","title","status"), production_type:"category", scheduled_at:"start_at", delivery_date:"due_at", budget_cents:"budget", team_notes:"notes" } },
  catalog_items: { table: "service_catalog", cols: same("name") },
  message_templates: { table: "message_templates", cols: { title:"name", channel:"channel", body:"body" } },
  tasks: { table: "activities", cols: same("title","description","due_at","company_id","completed_at"), read: { status:"CASE WHEN completed_at IS NOT NULL THEN 'Concluída' WHEN due_at < NOW() THEN 'Atrasada' ELSE 'Pendente' END" }, where: "due_at IS NOT NULL", fixed: { kind:"task" } },
  activities: { table: "activities", cols: { ...same("kind","company_id"), subject:"title", body:"description" } },
  financial_entries: { table: "finance_entries", cols: { ...same("description","status","due_date","company_id","contract_id","category"), kind:"entry_type", amount_cents:"amount", paid_at:"paid_at" } },
};
const money = ["value_cents","amount_cents","budget_cents"];
function select(m: Map) {
  const cols = Object.entries(m.cols).map(([k,c]) => `${m.read?.[k] ?? (money.includes(k) ? `ROUND(${c}*100)::float8` : c)} AS "${k}"`);
  for (const [k,sql] of Object.entries(m.read ?? {})) if (!(k in m.cols)) cols.push(`${sql} AS "${k}"`);
  return ["id", ...cols].join(",");
}
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
async function handle(req: NextRequest) {
  if (!hasSession(req)) return bad("Acesso não autorizado.", 401);
  const q = req.nextUrl.searchParams, name = q.get("entity") || "", id = q.get("id");
  if (!Object.hasOwn(E, name)) return bad("Módulo inválido.");
  const m = E[name];
  try {
    if (req.method === "GET") {
      const r = await db().query(`SELECT ${select(m)} FROM ${m.table} ${m.where ? "WHERE " + m.where : ""} ORDER BY created_at DESC LIMIT 1000`);
      return NextResponse.json({ data: r.rows });
    }
    if (req.method !== "POST" && !id) return bad("ID ausente.");
    if (req.method === "DELETE") {
      const r = await db().query(`DELETE FROM ${m.table} WHERE id=$1`, [id]);
      return r.rowCount ? NextResponse.json({ deleted: true }) : bad("Registro não encontrado.", 404);
    }
    const input = await req.json() as Record<string, unknown>;
    const data: Record<string, unknown> = {};
    for (const [k,v] of Object.entries(input)) {
      if (!Object.hasOwn(m.cols, k)) return bad("Campo inválido: " + k);
      // Vazio não é enviado na criação, para o banco usar o valor padrão
      if (req.method === "POST" && (v === null || v === "")) continue;
      data[m.cols[k]] = money.includes(k) && v !== null ? Number(v) / 100 : v;
    }
    if (req.method === "POST") {
      Object.assign(data, m.fixed);
      if (name === "companies") data.legal_name ||= data.trade_name;
      if (name === "tasks") data.due_at ||= new Date().toISOString();
    }
    const keys = Object.keys(data), vals = Object.values(data);
    if (!keys.length) return bad("Nada para salvar.");
    const sql = req.method === "POST"
      ? `INSERT INTO ${m.table} (${keys.join(",")}) VALUES (${keys.map((_,i)=>"$"+(i+1)).join(",")}) RETURNING id`
      : `UPDATE ${m.table} SET ${keys.map((k,i)=>`${k}=$${i+1}`).join(",")} WHERE id=$${keys.length+1} RETURNING id`;
    const r = await db().query(sql, req.method === "POST" ? vals : [...vals, id]);
    return r.rowCount ? NextResponse.json({ data: r.rows[0] }) : bad("Registro não encontrado.", 404);
  } catch (e) { console.error("[DS CRM]", e); return bad("Não foi possível concluir. Confira os campos obrigatórios.", 500); }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
