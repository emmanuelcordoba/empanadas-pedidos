"use client";

import { useActionState } from "react";
import { login, type LoginState } from "../auth-actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <form action={action} className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-sm">
        <h1 className="font-display text-3xl font-extrabold">Panel de pedidos</h1>
        <label htmlFor="email" className="mt-6 block font-semibold">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="username"
          defaultValue={state.email}
          className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3"
        />
        <label htmlFor="password" className="mt-4 block font-semibold">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3"
        />
        {state.error && <p className="mt-2 text-sm text-rose-700">{state.error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="mt-6 w-full rounded-2xl bg-brasa py-3 font-bold text-crema disabled:opacity-50"
        >
          {pending ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}
