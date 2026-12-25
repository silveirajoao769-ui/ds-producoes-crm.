import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STAGES = [
  "novo_lead",
  "contato_realizado",
  "aguardando",
  "interessado",
  "proposta_enviada",
  "negociacao",
  "fechado",
  "perdido"
];

export async function POST(req: NextRequest) {
  if (!hasSession(req)) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });

  const body = await req.json() as { action?: string; id?: string };
  if (!body.action || !body.id) return NextResponse.json({ error: "Ação ou registro não informado." }, { status: 400 });

  const client = await db().connect();
  let transaction = false;

  const log = async (
    companyId: string,
    dealId: string | null,
    kind: string,
    title: string,
    description: string,
    days?: number
  ) => client.query(
    "INSERT INTO activities (company_id, deal_id, kind, title, description, due_at) VALUES ($1,$2,$3,$4,$5,CASE WHEN $6::int IS NULL THEN NULL ELSE NOW() + make_interval(days => $6::int) END)",
    [companyId, dealId, kind, title, description, days ?? null]
  );

  try {
    await client.query("BEGIN");
    transaction = true;

    if (body.action === "contact" || body.action === "opportunity") {
      const companyResult = await client.query<{ id: string; name: string; phone: string | null }>(
        "SELECT id, COALESCE(NULLIF(trade_name,''), legal_name) AS name, COALESCE(NULLIF(whatsapp,''),phone) AS phone FROM companies WHERE id=$1 FOR UPDATE",
        [body.id]
      );
      const company = companyResult.rows[0];
      if (!company) {
        await client.query("ROLLBACK");
        transaction = false;
        return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });
      }

      const openDeal = await client.query<{ id: string; stage: string }>(
        "SELECT id, stage FROM deals WHERE company_id=$1 AND stage NOT IN ('fechado','perdido') ORDER BY created_at DESC LIMIT 1",
        [company.id]
      );
      const deal = openDeal.rows[0];

      if (body.action === "contact") {
        await log(
          company.id,
          deal?.id ?? null,
          "whatsapp",
          "Contato iniciado pelo CRM",
          "O WhatsApp foi aberto com uma mensagem pré-preenchida. O CRM não envia mensagens automaticamente. Confirme o envio e registre a resposta do cliente."
        );
        await log(
          company.id,
          deal?.id ?? null,
          "follow_up",
          "Retornar contato: " + company.name,
          "Retorno criado automaticamente após abrir o WhatsApp. Verifique se a mensagem foi enviada e acompanhe a resposta.",
          2
        );
        if (deal?.stage === "novo_lead") {
          await client.query("UPDATE deals SET stage='contato_realizado', updated_at=NOW() WHERE id=$1", [deal.id]);
          await log(company.id, deal.id, "note", "Etapa atualizada", "Etapa alterada de novo_lead para contato_realizado após o registro do contato.");
        }
        await client.query("COMMIT");
        transaction = false;
        return NextResponse.json({ ok: true, message: "Contato registrado e retorno criado para daqui a 2 dias." });
      }

      if (deal) {
        await client.query("COMMIT");
        transaction = false;
        return NextResponse.json({ ok: true, existing: true, opportunityId: deal.id, message: "Essa empresa já tem uma oportunidade em aberto. Não foi criada outra." });
      }

      const created = await client.query<{ id: string }>(
        "INSERT INTO deals (company_id, title, stage, value, probability, notes) VALUES ($1,$2,'novo_lead',0,10,$3) RETURNING id",
        [company.id, "Oportunidade: " + company.name, "Criada pelo CRM."]
      );
      await log(company.id, created.rows[0].id, "note", "Oportunidade criada", "Oportunidade adicionada ao início do funil comercial.");
      await client.query("COMMIT");
      transaction = false;
      return NextResponse.json({ ok: true, opportunityId: created.rows[0].id, message: "Oportunidade criada no início do funil." }, { status: 201 });
    }

    if (body.action === "advance" || body.action === "lose") {
      const dealResult = await client.query<{ id: string; company_id: string; stage: string }>(
        "SELECT id, company_id, stage FROM deals WHERE id=$1 FOR UPDATE",
        [body.id]
      );
      const deal = dealResult.rows[0];
      if (!deal) {
        await client.query("ROLLBACK");
        transaction = false;
        return NextResponse.json({ error: "Oportunidade não encontrada." }, { status: 404 });
      }

      if (body.action === "lose") {
        if (deal.stage === "fechado" || deal.stage === "perdido") {
          await client.query("ROLLBACK");
          transaction = false;
          return NextResponse.json({ error: "Esta oportunidade já está encerrada." }, { status: 409 });
        }
        await client.query("UPDATE deals SET stage='perdido', updated_at=NOW() WHERE id=$1", [deal.id]);
        await log(deal.company_id, deal.id, "note", "Oportunidade perdida", "Etapa alterada de " + deal.stage + " para perdido.");
        await client.query("COMMIT");
        transaction = false;
        return NextResponse.json({ ok: true, stage: "perdido", message: "Oportunidade marcada como perdida e histórico registrado." });
      }

      const index = STAGES.indexOf(deal.stage);
      if (index < 0 || index >= STAGES.indexOf("fechado")) {
        await client.query("ROLLBACK");
        transaction = false;
        return NextResponse.json({ error: "Esta oportunidade não pode avançar de etapa." }, { status: 409 });
      }
      const next = STAGES[index + 1];
      await client.query("UPDATE deals SET stage=$1, updated_at=NOW() WHERE id=$2", [next, deal.id]);
      await log(deal.company_id, deal.id, "note", "Etapa da oportunidade atualizada", "Etapa alterada de " + deal.stage + " para " + next + ".");
      await client.query("COMMIT");
      transaction = false;
      return NextResponse.json({ ok: true, stage: next, message: "Oportunidade avançada para " + next + ". Histórico registrado." });
    }

    await client.query("ROLLBACK");
    transaction = false;
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  } catch (error) {
    if (transaction) await client.query("ROLLBACK").catch(() => undefined);
    console.error("[DS CRM] Automação falhou:", error);
    return NextResponse.json({ error: "Não foi possível executar a automação." }, { status: 500 });
  } finally {
    client.release();
  }
}
