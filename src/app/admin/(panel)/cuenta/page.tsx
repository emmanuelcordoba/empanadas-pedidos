"use client";

import { useActionState } from "react";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-rules";
import { changeOwnPassword, type FormState } from "../../users-actions";

const input = "mt-1 w-full rounded-xl border border-stone-300 px-4 py-3";

export default function AccountPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(changeOwnPassword, {});
  return (
    <form action={action} className="mx-auto grid max-w-md gap-4 rounded-2xl bg-white p-6 shadow-sm">
      <h1 className="font-display text-2xl font-extrabold">Cambiar mi contraseña</h1>
      <label className="font-semibold">
        Contraseña actual
        <input name="current" type="password" required autoComplete="current-password" className={input} />
      </label>
      <label className="font-semibold">
        Nueva contraseña
        <input name="next" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={input} />
      </label>
      <label className="font-semibold">
        Repetir nueva contraseña
        <input name="confirm" type="password" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={input} />
      </label>
      {state.error && <p className="text-sm text-rose-700">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
      <button type="submit" disabled={pending} className="rounded-2xl bg-brasa py-3 font-bold text-crema disabled:opacity-50">
        {pending ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}
