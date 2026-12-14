"use server";

import { redirect } from "next/navigation";
import { authenticate, endSession, homeFor, startSession } from "@/lib/auth";

export type LoginState = { error?: string; email?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const user = email && password ? await authenticate(email, password) : null;
  if (!user) {
    // Demora fija: encarece la fuerza bruta sin infraestructura extra.
    await new Promise((r) => setTimeout(r, 800));
    return { error: "Email o contraseña incorrectos", email };
  }
  await startSession(user);
  redirect(homeFor(user));
}

export async function logout() {
  await endSession();
  redirect("/admin/login");
}
