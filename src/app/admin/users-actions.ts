"use server";

import { and, count, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { normalizeEmail, requireAdmin, requireUser, startSession } from "@/lib/auth";
import { PICKUP_POINT_IDS } from "@/lib/config";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "@/lib/password";

export type FormState = { ok?: string; error?: string };

const password = z.string().min(MIN_PASSWORD_LENGTH, `La contraseña necesita al menos ${MIN_PASSWORD_LENGTH} caracteres`).max(200);

const RoleFields = z
  .object({
    role: z.enum(["admin", "cadete"]),
    pickupPoint: z.enum(PICKUP_POINT_IDS).optional(),
  })
  .refine((d) => d.role === "admin" || d.pickupPoint, { message: "Un cadete necesita un punto de retiro", path: ["pickupPoint"] });

const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Datos inválidos";

/** Cuenta admins activos excluyendo a un usuario: evita quedarse sin nadie que administre. */
async function otherActiveAdmins(excludeId: number) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.active, true), ne(users.id, excludeId)));
  return n;
}

export async function createUser(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = z
    .object({ name: z.string().trim().min(2, "Ingresá el nombre").max(80), email: z.email("Email inválido"), password })
    .and(RoleFields)
    .safeParse({
      name: formData.get("name"),
      email: normalizeEmail(String(formData.get("email") ?? "")),
      password: formData.get("password"),
      role: formData.get("role"),
      pickupPoint: formData.get("pickupPoint") || undefined,
    });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const d = parsed.data;
  const exists = await db.query.users.findFirst({ where: sql`lower(${users.email}) = ${d.email}`, columns: { id: true } });
  if (exists) return { error: "Ya existe un usuario con ese email" };

  await db.insert(users).values({
    name: d.name,
    email: d.email,
    passwordHash: await hashPassword(d.password),
    role: d.role,
    pickupPoint: d.role === "cadete" ? d.pickupPoint : null,
  });
  revalidatePath("/admin/usuarios");
  return { ok: `Usuario ${d.email} creado. Pasale la contraseña por un canal privado.` };
}

export async function updateUserRole(formData: FormData) {
  const me = await requireAdmin();
  const d = z
    .object({ id: z.coerce.number().int().positive() })
    .and(RoleFields)
    .parse({ id: formData.get("id"), role: formData.get("role"), pickupPoint: formData.get("pickupPoint") || undefined });
  if (d.id === me.id && d.role !== "admin") throw new Error("No podés quitarte el rol de admin a vos mismo");

  await db
    .update(users)
    .set({ role: d.role, pickupPoint: d.role === "cadete" ? d.pickupPoint : null })
    .where(eq(users.id, d.id));
  revalidatePath("/admin/usuarios");
}

/** Activar/desactivar. Desactivar incrementa la versión de sesión: lo saca al instante. */
export async function setUserActive(formData: FormData) {
  const me = await requireAdmin();
  const d = z.object({ id: z.coerce.number().int().positive(), active: z.enum(["1", "0"]) }).parse(Object.fromEntries(formData));
  const active = d.active === "1";
  if (!active) {
    if (d.id === me.id) throw new Error("No podés desactivarte a vos mismo");
    const target = await db.query.users.findFirst({ where: eq(users.id, d.id), columns: { role: true } });
    if (target?.role === "admin" && (await otherActiveAdmins(d.id)) === 0) throw new Error("Tiene que quedar al menos un admin activo");
  }
  await db
    .update(users)
    .set({ active, sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, d.id));
  revalidatePath("/admin/usuarios");
}

export async function resetUserPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const parsed = z.object({ id: z.coerce.number().int().positive(), password }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  if (parsed.data.id === me.id) return { error: "Para tu propia contraseña usá «Mi cuenta»" };

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.password), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, parsed.data.id));
  revalidatePath("/admin/usuarios");
  return { ok: "Contraseña cambiada. Se cerraron sus sesiones abiertas." };
}

export async function changeOwnPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const parsed = z
    .object({ current: z.string().min(1, "Ingresá tu contraseña actual"), next: password, confirm: z.string() })
    .refine((d) => d.next === d.confirm, { message: "Las contraseñas nuevas no coinciden" })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  if (!(await verifyPassword(parsed.data.current, me.passwordHash))) return { error: "La contraseña actual no es correcta" };

  const [updated] = await db
    .update(users)
    .set({ passwordHash: await hashPassword(parsed.data.next), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, me.id))
    .returning({ id: users.id, sessionVersion: users.sessionVersion });
  // Cierra las demás sesiones y deja abierta solo esta, con la versión nueva.
  await startSession(updated);
  return { ok: "Contraseña actualizada. Se cerraron tus otras sesiones." };
}
