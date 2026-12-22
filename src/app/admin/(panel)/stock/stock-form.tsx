"use client";

import { useActionState, useState } from "react";
import { VARIETIES } from "@/lib/config";
import { addStockMovements, type StockFormState } from "../../stock-actions";

export function StockForm() {
  const [state, action, pending] = useActionState<StockFormState, FormData>(addStockMovements, {});
  const [kind, setKind] = useState<"compra" | "ajuste">("compra");
  // Se limpia tras guardar con éxito: cambia la key del formulario.
  const formKey = state.ok ?? "inicial";

  return (
    <form key={formKey} action={action} className="grid gap-4">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">Tipo de movimiento</legend>
        {(
          [
            ["compra", "Compra al proveedor"],
            ["ajuste", "Ajuste (+ / −)"],
          ] as const
        ).map(([value, label]) => (
          <label
            key={value}
            className={`cursor-pointer rounded-xl border-2 px-4 py-2 text-sm font-semibold ${kind === value ? "border-brasa bg-brasa text-crema" : "border-stone-200"}`}
          >
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
            {label}
          </label>
        ))}
      </fieldset>
      <p className="text-sm text-stone-600">
        {kind === "compra"
          ? "Cantidades en unidades (1 docena = 12). Dejá vacío lo que no compraste."
          : "Para corregir: positivo suma, negativo resta (por ejemplo −2 por roturas)."}
      </p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {VARIETIES.map((v) => (
          <label key={v.id} className="flex items-center justify-between gap-3 rounded-xl bg-masa/60 px-3 py-2 text-sm">
            <span className="font-medium">{v.name}</span>
            <input
              name={`qty_${v.id}`}
              type="number"
              inputMode="numeric"
              step={1}
              min={kind === "compra" ? 0 : undefined}
              placeholder="0"
              aria-label={`Cantidad de ${v.name}`}
              className="w-20 rounded-lg border border-stone-300 px-2 py-1.5 text-center font-semibold"
            />
          </label>
        ))}
      </div>
      <label className="text-sm font-semibold">
        Nota <span className="font-normal text-stone-500">(opcional)</span>
        <input name="note" maxLength={200} placeholder="Ej.: pedido proveedor 22/12" className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 font-normal" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-xl bg-brasa px-5 py-2.5 font-bold text-crema disabled:opacity-50">
          {pending ? "Guardando…" : kind === "compra" ? "Registrar compra" : "Registrar ajuste"}
        </button>
        {state.error && <p className="text-sm text-rose-700">{state.error}</p>}
        {state.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
      </div>
    </form>
  );
}
