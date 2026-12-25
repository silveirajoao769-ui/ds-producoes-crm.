import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasSession } from "@/lib/session";
export const runtime = "nodejs";
const STAGES = ["novo_lead","contato_realizado","aguardando","interessado","proposta_enviada","negociacao","fechado"];

export async function POST(req: NextRequest) {
  if (!hasSession(req)) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  const { action, id } = await req.json();
  const c = await db().connect();
  const log = (company: string, deal: string | null, kind: string, title: string, days?: number) =>
    c.query("INSERT INTO activities (company_id,deal_id,kind,title,due_at) VALUES ($1,$2,$3,$4, NOW() + make_interval(days => $5::int))", [company, deal, kind, title, days ?? null]);
  let message = "";
  try {
    await c.query("BEGIN");
    if (action === "contact" || action === "opportunity") {
      const company = (await c.query("SELECT id, COALESCE(NULLIF(trade_name,''),legal_name) AS name FROM companies WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!company) throw new Error("Empresa não encontrada");
      const open = (await c.query("SELECT id,stage FROM deals WHERE company_id=$1 AND stage NOT IN ('fechado','perdido') LIMIT 1", [id])).rows[0];
      if (action === "contact") {
        await log(id, open?.id ?? null, "whatsapp", "Contato realizado por WhatsApp");
        await log(id, open?.id ?? null, "task", "Retornar contato: " + company.name, 2);
        if (open?.stage === "novo_lead") await c.query("UPDATE deals SET stage='contato_realizado', updated_at=NOW() WHERE id=$1", [open.id]);
        message = "Contato registrado e retorno criado para daqui a 2 dias.";
      } else if (open) message = "Essa empresa já tem uma oportunidade aberta.";
      else {
        const d = (await c.query("INSERT INTO deals (company_id,title,stage,notes) VALUES ($1,$2,'novo_lead',$3) RETURNING id", [id, "Oportunidade: " + company.name, "Criada pelo CRM"])).rows[0];
        await log(id, d.id, "note", "Oportunidade criada");
        message = "Oportunidade criada.";
      }
    } else if (action === "advance") {
      const d = (await c.query("SELECT company_id,stage FROM deals WHERE id=$1 FOR UPDATE", [id])).rows[0];
      const next = d && STAGES.includes(d.stage) ? STAGES[STAGES.indexOf(d.stage) + 1] : undefined;
      if (!next) message = "Essa oportunidade não tem próxima etapa.";
      else {
        await c.query("UPDATE deals SET stage=$2, updated_at=NOW() WHERE id=$1", [id, next]);
        await log(d.company_id, id, "note", `Etapa: ${d.stage} → ${next}`);
        message = "Etapa avançada.";
      }
    } else throw new Error("Ação inválida");
    await c.query("COMMIT");
    return NextResponse.json({ message });
  } catch (e) {
    await c.query("ROLLBACK");
    console.error("[DS CRM]", e);
    return NextResponse.json({ error: "A automação não foi concluída." }, { status: 500 });
  } finally { c.release(); }
}
