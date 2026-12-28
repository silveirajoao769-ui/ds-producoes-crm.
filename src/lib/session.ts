import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";

const cookieName = "ds_crm_session";
const trustedDeviceMs = 1000 * 60 * 60 * 24 * 180;

function signature(value: string) {
  const secret = process.env.CRM_SESSION_SECRET;
  if (!secret) throw new Error("CRM_SESSION_SECRET não configurado");
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function createSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + trustedDeviceMs })).toString("base64url");
  return { name: cookieName, value: payload + "." + signature(payload) };
}

export function hasSession(req: NextRequest) {
  try {
    const token = req.cookies.get(cookieName)?.value || "";
    const [payload, supplied] = token.split(".");
    if (!payload || !supplied) return false;
    const expected = signature(payload);
    const a = Buffer.from(supplied), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof data.exp === "number" && data.exp > Date.now();
  } catch {
    return false;
  }
}

export function clearSession() {
  return cookieName;
}
