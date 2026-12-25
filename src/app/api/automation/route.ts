import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { hasSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let pool: Pool | null = null;
function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_NOT_CONFIGURED");
  pool ??= new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 3, connectionTimeoutMillis: 5000 });
  return pool;
}

export async function POST(req: NextRequest) {
  if (!hasSession(req)) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  const client = await db().connect();
  let inTransaction = false;
  try {
    const body = await req.json() as { action?: string; companyId?: string; opportunityId?: string };
    await client.query("BEGIN");
    inTransaction = true;

    if (body.action === "whatsapp_contact" && body.companyId) {
      const company = await client.query<{ id: string; name: string; phone: string | null }>("SELECT id, name, phone FROM companies WHERE id = $1 FOR UPDATE", [body.companyId]);
      if (!company.rowCount) { await client.query("ROLLBACK"); inTransaction = false; return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 }); }
      const c = company.rows[0];
      await client.query(
        "INSERT INTO activities (kind, subject, body, company_id, happened_at) VALUES ('whatsapp', $1, $2, $3, NOW())",
        ["Contato iniciado pelo CRM", `O WhatsApp da empresa foi aberto pelo CRM. Isso não confirma que a mensagem foi enviada. Telefone: ${c.phone || "não informado"}.`, c.id]
      );
      const task = await client.query(
        "INSERT INTO tasks (title, description, status, priority, due_at, company_id) VALUES ($1, $2, 'pending', 'normal', NOW() + INTERVAL '2 days', $3) RETURNING id, due_at",
        [`Retornar contato: ${c.name}`, "Tarefa criada automaticamente após abrir o WhatsApp. Verifique se a mensagem foi enviada e registre a resposta do cliente.", c.id]
      );
      await client.query("COMMIT"); inTransaction = false;
      return NextResponse.json({ ok: true, message: "Contato registrado e retorno agendado para daqui a 2 dias.", task: task.rows[0] });
    }

    if (body.action === "create_opportunity" && body.companyId) {
      const company = await client.query<{ id: string; name: string }>("SELECT id, name FROM companies WHERE id = $1", [body.companyId]);
      if (!company.rowCount) { await client.query("ROLLBACK"); inTransaction = false; return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 }); }
      const existing = await client.query("SELECT id FROM opportunities WHERE company_id = $1 AND stage NOT IN ('won','lost') ORDER BY created_at DESC LIMIT 1", [body.companyId]);
      if (existing.rowCount) {
        await client.query("COMMIT"); inTransaction = false;
        return NextResponse.json({ ok: true, existing: true, opportunityId: existing.rows[0].id, message: "Já existe uma oportunidade em aberto para esta empresa." });
      }
      const created = await client.query(
        "INSERT INTO opportunities (company_id, title, description, stage, probability, value_cents) VALUES ($1, $2, $3, 'prospecting', 10, 0) RETURNING id",
        [body.companyId, `Produção comercial — ${company.rows[0].name}`, "Oportunidade criada automaticamente a partir do cadastro da empresa."]
      );
      await client.query("INSERT INTO activities (kind, subject, body, company_id, opportunity_id) VALUES ('note', 'Oportunidade criada', 'Oportunidade comercial criada pelo botão de automação do CRM.', $1, $2)", [body.companyId, created.rows[0].id]);
      await client.query("COMMIT"); inTransaction = false;
      return NextResponse.json({ ok: true, opportunityId: created.rows[0].id, message: "Oportunidade criada no início do funil." }, { status: 201 });
    }

    if (body.action === "advance_opportunity" && body.opportunityId) {
      const stages = ["prospecting", "qualification", "proposal", "negotiation", "won"];
      const current = await client.query<{ id: string; title: string; stage: string; company_id: string | null }>("SELECT id, title, stage, company_id FROM opportunities WHERE id = $1 FOR UPDATE", [body.opportunityId]);
      if (!current.rowCount) { await client.query("ROLLBACK"); inTransaction = false; return NextResponse.json({ error: "Oportunidade não encontrada." }, { status: 404 }); }
      const item = current.rows[0];
      const index = stages.indexOf(item.stage);
      if (index < 0 || index >= stages.length - 1) { await client.query("ROLLBACK"); inTransaction = false; return NextResponse.json({ error: "Esta oportunidade não pode avançar de etapa." }, { status: 409 }); }
      const next = stages[index + 1];
      await client.query("UPDATE opportunities SET stage = $1, updated_at = NOW() WHERE id = $2", [next, item.id]);
      await client.query("INSERT INTO activities (kind, subject, body, company_id, opportunity_id) VALUES ('note', 'Etapa da oportunidade atualizada', $1, $2, $3)", [`Etapa alterada automaticamente de ${item.stage} para ${next}.`, item.company_id, item.id]);
      await client.query("COMMIT"); inTransaction = false;
      return NextResponse.json({ ok: true, stage: next, message: `Oportunidade avançada para ${next}.` });
    }

    await client.query("ROLLBACK"); inTransaction = false;
    return NextResponse.json({ error: "Ação de automação inválida ou incompleta." }, { status: 400 });
  } catch (error) {
    if (inTransaction) await client.query("ROLLBACK").catch(() => undefined);
    console.error("[DS CRM] Automação falhou:", error);
    return NextResponse.json({ error: "Não foi possível executar a automação." }, { status: 500 });
  } finally {
    client.release();
  }
}
