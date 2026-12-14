"use client";

import { useActionState, useState } from "react";
import { PICKUP_POINTS } from "@/lib/config";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-rules";
import { createUser, resetUserPassword, type FormState } from "../../users-actions";

const input = "w-full rounded-xl border border-stone-300 px-3 py-2";

function Feedback({ state }: { state: FormState }) {
  if (state.error) return <p className="text-sm text-rose-700">{state.error}</p>;
  if (state.ok) return <p className="text-sm text-emerald-700">{state.ok}</p>;
  return null;
}

export function CreateUserForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createUser, {});
  const [role, setRole] = useState<"admin" | "cadete">("cadete");

  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
      <label className="text-sm lg:col-span-1">
        <span className="font-semibold">Nombre</span>
        <input name="name" required className={input} />
      </label>
      <label className="text-sm lg:col-span-2">
        <span className="font-semibold">Email</span>
        <input name="email" type="email" required autoComplete="off" className={input} />
      </label>
      <label className="text-sm">
        <span className="font-semibold">Rol</span>
        <select name="role" value={role} onChange={(e) => setRole(e.target.value as "admin" | "cadete")} className={input}>
          <option value="cadete">Cadete</option>
          <option value="admin">Admin</option>
        </select>
      </label>
      <label className="text-sm">
        <span className="font-semibold">Punto</span>
        <select name="pickupPoint" disabled={role === "admin"} className={`${input} disabled:opacity-40`}>
          {PICKUP_POINTS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        <span className="font-semibold">Contraseña inicial</span>
        <input name="password" type="text" required minLength={MIN_PASSWORD_LENGTH} autoComplete="new-password" className={input} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-6">
        <button type="submit" disabled={pending} className="rounded-xl bg-brasa px-4 py-2 font-semibold text-crema disabled:opacity-50">
          {pending ? "Creando…" : "Crear usuario"}
        </button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function ResetPasswordForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resetUserPassword, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <input
        name="password"
        type="text"
        required
        minLength={MIN_PASSWORD_LENGTH}
        placeholder="Nueva contraseña"
        aria-label="Nueva contraseña"
        autoComplete="new-password"
        className="w-40 rounded-lg border border-stone-300 px-2 py-1.5 text-sm"
      />
      <button type="submit" disabled={pending} className="rounded-lg bg-stone-100 px-3 py-1.5 text-sm font-semibold">
        Cambiar
      </button>
      <Feedback state={state} />
    </form>
  );
}
