import { NextRequest, NextResponse } from "next/server";
import { createSession, clearSession, hasSession } from "@/lib/session";
import { verifyAdminPassword } from "@/lib/credentials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TRUSTED_DEVICE_MAX_AGE = 60 * 60 * 24 * 180;

export async function POST(req: NextRequest) {
  try {
    if (!process.env.CRM_SESSION_SECRET) {
      return NextResponse.json({ error: "A sessão ainda não está configurada na Vercel." }, { status: 503 });
    }
    const body = await req.json();
    const supplied = typeof body.password === "string" ? body.password : "";
    if (!supplied || !(await verifyAdminPassword(supplied))) {
      return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
    }

    const session = createSession();
    const response = NextResponse.json({ ok: true, trustedDevice: true, sessionDays: 180 });
    response.cookies.set(session.name, session.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: TRUSTED_DEVICE_MAX_AGE
    });
    return response;
  } catch (error) {
    console.error("[DS CRM] Login falhou:", error);
    return NextResponse.json({ error: "Não foi possível validar o acesso ou conectar ao banco." }, { status: 503 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(clearSession(), "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0
  });
  return response;
}

export async function GET(req: NextRequest) {
  return NextResponse.json({
    authenticated: hasSession(req),
    configured: !!process.env.CRM_ADMIN_PASSWORD && !!process.env.CRM_SESSION_SECRET
  });
}
