import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";

type Credential = { password_hash: string; password_salt: string };

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function verifyAdminPassword(password: string) {
  const master = process.env.CRM_ADMIN_PASSWORD || "";
  if (master && safeEqual(password, master)) return true;

  const table = await db().query<{ exists: boolean }>(
    "SELECT to_regclass('public.crm_auth_credentials') IS NOT NULL AS exists"
  );
  if (table.rows[0]?.exists) {
    const stored = await db().query<Credential>(
      "SELECT password_hash, password_salt FROM crm_auth_credentials WHERE id = 1"
    );
    const credential = stored.rows[0];
    if (credential) {
      const hash = scryptSync(password, credential.password_salt, 64).toString("hex");
      return safeEqual(hash, credential.password_hash);
    }
  }
  return false;
}

export function verifyRecoveryPassword(password: string) {
  const master = process.env.CRM_ADMIN_PASSWORD || "";
  return !!master && safeEqual(password, master);
}

export async function setAdminPassword(password: string) {
  await db().query(`
    CREATE TABLE IF NOT EXISTS crm_auth_credentials (
      id SMALLINT PRIMARY KEY CHECK (id = 1),
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  await db().query(
    "INSERT INTO crm_auth_credentials (id, password_hash, password_salt) VALUES (1, $1, $2) ON CONFLICT (id) DO UPDATE SET password_hash = EXCLUDED.password_hash, password_salt = EXCLUDED.password_salt, updated_at = NOW()",
    [hash, salt]
  );
}
