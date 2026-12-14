import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { count, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { users, type User } from "./db/schema";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession } from "./session";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Comparación en tiempo constante contra ADMIN_PASSWORD (solo para crear el primer admin). */
function matchesBootstrapPassword(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Valida credenciales. Si todavía no hay usuarios, el email + ADMIN_PASSWORD crea el primer admin
 * (bajo un advisory lock para que dos intentos simultáneos no creen dos "primeros").
 */
export async function authenticate(emailRaw: string, password: string): Promise<User | null> {
  const email = normalizeEmail(emailRaw);

  const [{ n }] = await db.select({ n: count() }).from(users);
  if (n === 0) {
    if (!matchesBootstrapPassword(password)) return null;
    const passwordHash = await hashPassword(password);
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(424242)`);
      const [{ n: again }] = await tx.select({ n: count() }).from(users);
      if (again > 0) return null;
      const [created] = await tx
        .insert(users)
        .values({ name: email.split("@")[0], email, passwordHash, role: "admin", lastLoginAt: new Date() })
        .returning();
      return created;
    });
  }

  const user = await db.query.users.findFirst({ where: sql`lower(${users.email}) = ${email}` });
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || !user.active) return null;

  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  return user;
}

export async function startSession(user: Pick<User, "id" | "sessionVersion">) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession({ userId: user.id, version: user.sessionVersion }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * Usuario actual, revalidado contra la base en cada request (memoizado por request con cache()).
 * Desactivar a alguien o cambiarle la contraseña corta su sesión al instante.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const claims = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const user = await db.query.users.findFirst({ where: eq(users.id, claims.userId) });
  if (!user || !user.active || user.sessionVersion !== claims.version) return null;
  return user;
});

/** Página de inicio según el rol. */
export function homeFor(user: Pick<User, "role" | "pickupPoint">): string {
  return user.role === "admin" ? "/admin" : `/admin/hoja/${user.pickupPoint}`;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") redirect(homeFor(user));
  return user;
}

/** Admin: cualquier punto. Cadete: solo el suyo. */
export async function requirePointAccess(point: string): Promise<User> {
  const user = await requireUser();
  if (user.role === "admin" || user.pickupPoint === point) return user;
  redirect(homeFor(user));
}
