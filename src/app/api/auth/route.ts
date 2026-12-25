import { NextRequest, NextResponse } from "next/server";
import { createSession, clearSession, hasSession } from "@/lib/session";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const password = process.env.CRM_ADMIN_PASSWORD;
    const secret = process.env.CRM_SESSION_SECRET;
    if (!password || !secret) {
      return NextResponse.json({ error: "Configure CRM_ADMIN_PASSWORD e CRM_SESSION_SECRET na Vercel." }, { status: 503 });
    }

    const body = await req.json();
    const supplied = typeof body.password === "string" ? body.password : "";
    const a = Buffer.from(supplied);
    const b = Buffer.from(password);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
    }

    const session = createSession();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(session.name, session.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 60 * 60 * 12
    });
    return response;
  } catch (error) {
    console.error("[DS CRM] Login falhou:", error);
    return NextResponse.json({
      error: "Não foi possível entrar. Tente novamente."
    }, { status: 503 });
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
