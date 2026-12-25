import { NextRequest, NextResponse } from "next/server";
import { hasSession } from "@/lib/session";
import { setAdminPassword, verifyAdminPassword } from "@/lib/credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!hasSession(req)) return NextResponse.json({ error: "Acesso não autorizado." }, { status: 401 });
  try {
    const body = await req.json();
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    if (newPassword.length < 10 || newPassword.length > 128) {
      return NextResponse.json({ error: "A nova senha deve ter entre 10 e 128 caracteres." }, { status: 400 });
    }
    if (!(await verifyAdminPassword(currentPassword))) {
      return NextResponse.json({ error: "A senha atual está incorreta." }, { status: 401 });
    }
    await setAdminPassword(newPassword);
    return NextResponse.json({ ok: true, message: "Senha alterada com segurança." });
  } catch (error) {
    console.error("[DS CRM] Alteração de senha falhou:", error);
    return NextResponse.json({ error: "Não foi possível alterar a senha." }, { status: 500 });
  }
}
