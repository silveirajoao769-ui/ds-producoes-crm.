import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type EntityMap = {
  table: string;
  cols: Record<string, string>;
  read?: Record<string, string>;
  where?: string;
  fixed?: Record<string, string>;
};
const same = (...keys: string[]) => Object.fromEntries(keys.map((key) => [key, key]));
const entities: Record<string, EntityMap> = {
  companies: {
    table: "companies",
    cols: { name: "trade_name", legal_name: "legal_name", tax_id: "cnpj", email: "email", phone: "whatsapp", website: "website", status: "status", notes: "notes" },
    read: { name: "COALESCE(NULLIF(trade_name,''),legal_name)", phone: "COALESCE(NULLIF(whatsapp,''),phone)" }
  },
  contacts: {
    table: "contacts",
    cols: { ...same("company_id", "name", "email", "notes"), phone: "whatsapp", position: "role" },
    read: { phone: "COALESCE(NULLIF(whatsapp,''),phone)" }
  },
  opportunities: {
    table: "deals",
    cols: { ...same("company_id", "title", "stage", "probability"), description: "notes", value_cents: "value", expected_close_date: "expected_close" },
    read: { value_cents: "ROUND(value * 100)::float8" }
  },
  proposals: {
    table: "proposals",
    cols: { ...same("company_id", "code", "title", "status", "valid_until"), opportunity_id: "deal_id", amount_cents: "amount", notes: "content" },
    read: { amount_cents: "ROUND(amount * 100)::float8" }
  },
  contracts: {
    table: "contracts",
    cols: { ...same("company_id", "proposal_id", "title", "status", "document_url", "notes"), amount_cents: "amount", starts_on: "start_date", ends_on: "end_date" },
    read: { amount_cents: "ROUND(amount * 100)::float8" }
  },
  productions: {
    table: "productions",
    cols: { ...same("company_id", "title", "status"), production_type: "category", scheduled_at: "start_at", delivery_date: "due_at", budget_cents: "budget", team_notes: "notes" },
    read: { budget_cents: "ROUND(budget * 100)::float8" }
  },
  catalog_items: { table: "service_catalog", cols: { ...same("name", "description", "category", "delivery_days", "active"), price_cents: "price" }, read: { price_cents: "ROUND(price * 100)::float8" } },
  message_templates: { table: "message_templates", cols: { title: "name", channel: "channel", body: "body", category: "category", active: "active" } },
  tasks: {
    table: "activities",
    cols: same("title", "description", "due_at", "company_id", "deal_id", "completed_at"),
    read: {
      description: "regexp_replace(COALESCE(description,''), '^\\[priority=(low|normal|high|urgent)\\]\\n?', '')",
      priority: "COALESCE(substring(description from '^\\[priority=(low|normal|high|urgent)\\]'), 'normal')",
      status: "CASE WHEN completed_at IS NOT NULL THEN 'Concluída' WHEN due_at < NOW() THEN 'Atrasada' ELSE 'Pendente' END"
    },
    where: "kind IN ('task','follow_up') AND due_at IS NOT NULL",
    fixed: { kind: "follow_up" }
  },
  activities: {
    table: "activities",
    cols: { ...same("kind", "company_id"), subject: "title", body: "description", opportunity_id: "deal_id" },
    where: "kind NOT IN ('task','follow_up')"
  },
  financial_entries: {
    table: "finance_entries",
    cols: { ...same("description", "status", "due_date", "company_id", "contract_id", "category"), kind: "entry_type", amount_cents: "amount", paid_at: "paid_at" },
    read: { amount_cents: "ROUND(amount * 100)::float8" }
  }
};
const moneyFields = new Set(["value_cents", "amount_cents", "budget_cents", "price_cents"]);
const priorities = new Set(["low", "normal", "high", "urgent"]);
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const quote = (identifier: string) => '"' + identifier.replaceAll('"', '""') + '"';

function selectColumns(map: EntityMap) {
  const columns = Object.entries(map.cols).map(([alias, column]) => {
    const expression = map.read?.[alias] ?? (moneyFields.has(alias) ? `ROUND(${column} * 100)::float8` : quote(column));
    return `${expression} AS ${quote(alias)}`;
  });
  for (const [alias, expression] of Object.entries(map.read ?? {})) {
    if (!(alias in map.cols)) columns.push(`${expression} AS ${quote(alias)}`);
  }
  return ["id", ...columns].join(", ");
}

function stripPriority(description: string | null | undefined) {
  return String(description ?? "").replace(/^\[priority=(low|normal|high|urgent)\]\n?/, "");
}
function getPriority(description: string | null | undefined) {
  return String(description ?? "").match(/^\[priority=(low|normal|high|urgent)\]/)?.[1] ?? "normal";
}

async function handle(req: NextRequest) {
  if (!hasSession(req)) return bad("Acesso não autorizado.", 401);
  const query = req.nextUrl.searchParams;
  const name = query.get("entity") || "";
  const id = query.get("id");
  if (!Object.hasOwn(entities, name)) return bad("Módulo inválido.");
  const map = entities[name];

  try {
    if (req.method === "GET") {
      const result = await db().query(
        `SELECT ${selectColumns(map)} FROM ${quote(map.table)} ${map.where ? "WHERE " + map.where : ""} ORDER BY created_at DESC LIMIT 1000`
      );
      return NextResponse.json({ data: result.rows });
    }

    if (req.method !== "POST" && !id) return bad("ID ausente.");

    if (req.method === "DELETE") {
      const conditions = name === "tasks" ? "id = $1 AND kind IN ('task','follow_up')" : name === "activities" ? "id = $1 AND kind NOT IN ('task','follow_up')" : "id = $1";
      const result = await db().query(`DELETE FROM ${quote(map.table)} WHERE ${conditions} RETURNING id`, [id]);
      return result.rowCount ? NextResponse.json({ deleted: true }) : bad("Registro não encontrado.", 404);
    }

    const input = await req.json() as Record<string, unknown>;
    const allowed = new Set([...Object.keys(map.cols), ...(name === "tasks" ? ["priority"] : [])]);
    const keys = Object.keys(input);
    if (keys.some((key) => !allowed.has(key))) return bad("Campo inválido.");
    const data: Record<string, unknown> = {};

    for (const key of keys) {
      if (name === "tasks" && (key === "priority" || key === "description")) continue;
      const value = input[key];
      if (req.method === "POST" && (value === null || value === "" || value === undefined)) continue;
      const column = map.cols[key];
      data[column] = moneyFields.has(key) && value !== null ? Number(value) / 100 : value;
    }

    if (name === "tasks") {
      const suppliedPriority = input.priority;
      if (suppliedPriority !== undefined && !priorities.has(String(suppliedPriority))) return bad("Prioridade inválida.");
      if (req.method === "POST" || input.description !== undefined || suppliedPriority !== undefined) {
        let priority = String(suppliedPriority ?? "normal");
        let description = String(input.description ?? "");
        if (req.method === "PATCH") {
          const existing = await db().query<{ description: string | null }>(
            "SELECT description FROM activities WHERE id = $1 AND kind IN ('task','follow_up')",
            [id]
          );
          if (!existing.rowCount) return bad("Tarefa não encontrada.", 404);
          const oldDescription = existing.rows[0].description;
          priority = String(suppliedPriority ?? getPriority(oldDescription));
          description = input.description === undefined ? stripPriority(oldDescription) : String(input.description ?? "");
        }
        data.description = `[priority=${priority}]\n${description}`;
      }
      if (req.method === "POST") {
        data.kind = "follow_up";
        if (!data.due_at) data.due_at = new Date().toISOString();
      }
    }

    if (req.method === "POST") {
      Object.assign(data, map.fixed);
      if (name === "companies") data.legal_name ||= data.trade_name;
    }
    const columns = Object.keys(data);
    if (!columns.length) return bad("Nada para salvar.");
    const values = Object.values(data);
    const sql = req.method === "POST"
      ? `INSERT INTO ${quote(map.table)} (${columns.map(quote).join(",")}) VALUES (${columns.map((_, index) => "$" + (index + 1)).join(",")}) RETURNING id`
      : `UPDATE ${quote(map.table)} SET ${columns.map((column, index) => quote(column) + " = $" + (index + 1)).join(",")} WHERE id = $${columns.length + 1}${name === "tasks" ? " AND kind IN ('task','follow_up')" : ""} RETURNING id`;
    const result = await db().query(sql, req.method === "POST" ? values : [...values, id]);
    return result.rowCount ? NextResponse.json({ data: result.rows[0] }, { status: req.method === "POST" ? 201 : 200 }) : bad("Registro não encontrado.", 404);
  } catch (error) {
    console.error("[DS CRM] Operação de registro falhou:", error);
    return bad("Não foi possível concluir. Confira os campos obrigatórios.", 500);
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
