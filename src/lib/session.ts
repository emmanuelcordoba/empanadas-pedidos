/**
 * Firma/verificación del token de sesión. Sin dependencias de Node ni de next/headers,
 * para poder usarlo tanto en proxy.ts como en Server Actions.
 */
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "emp_admin";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function key(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET falta o es muy corto (mínimo 32 caracteres).");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(): Promise<string> {
  return new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload.role === "admin";
  } catch {
    return false;
  }
}
