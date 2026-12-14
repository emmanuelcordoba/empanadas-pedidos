/**
 * Firma/verificación del token de sesión. Sin dependencias de Node ni de next/headers,
 * para poder usarlo tanto en proxy.ts como en el servidor.
 * El token solo prueba identidad; rol, estado y versión se revalidan contra la base.
 */
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "emp_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export type SessionClaims = { userId: number; version: number };

function key(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET falta o es muy corto (mínimo 32 caracteres).");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims): Promise<string> {
  return new SignJWT({ v: claims.version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(claims.userId))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    const userId = Number(payload.sub);
    const version = Number(payload.v);
    return Number.isInteger(userId) && Number.isInteger(version) ? { userId, version } : null;
  } catch {
    return null;
  }
}
