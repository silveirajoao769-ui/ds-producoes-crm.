import { NextRequest, NextResponse } from "next/server";
import { hasSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Schema creation is intentionally disabled. The CRM must use the existing
// production database structure and must never replay the incompatible schema.sql.
export async function POST(req: NextRequest) {
  if (!hasSession(req)) {
    return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  }
  return NextResponse.json({
    ok: false,
    error: "A preparação automática do banco foi desativada para proteger os dados existentes. A estrutura é somente verificada."
  }, { status: 410 });
}
