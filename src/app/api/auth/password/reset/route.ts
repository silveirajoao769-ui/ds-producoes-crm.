import { NextRequest, NextResponse } from "next/server";
import { setAdminPassword, verifyRecoveryPassword } from "@/lib/credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const recoveryPassword = typeof body.recoveryPassword === "string" ? body.recoveryPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    if (!verifyRecoveryPassword(recoveryPassword)) {
      return NextResponse.json({ error: "Senha de recuperação incorreta." }, { status: 401 });
    }
    if (newPassword.length < 10 || newPassword.length > 128) {
      return NextResponse.json({ error: "A nova senha deve ter entre 10 e 128 caracteres." }, { status: 400 });
    }
    await setAdminPassword(newPassword);
    return NextResponse.json({ ok: true, message: "Senha redefinida. Entre com a nova senha." });
  } catch (error) {
    console.error("[DS CRM] Redefinição de senha falhou:", error);
    return NextResponse.json({ error: "Não foi possível redefinir a senha." }, { status: 500 });
  }
}
