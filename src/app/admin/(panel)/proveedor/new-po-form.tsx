"use client";

import { useActionState, useState } from "react";
import { SUPPLIER_PRICE_PER_DOZEN, VARIETIES, type VarietyId } from "@/lib/config";
import { formatMoney } from "@/lib/format";
import { unitsLabel } from "@/lib/pricing";
import { createPurchaseOrder, type PurchaseFormState } from "../../purchase-actions";

type Row = { qty: string; price: string };
const empty = (): Record<string, Row> =>
  Object.fromEntries(VARIETIES.map((v) => [v.id, { qty: "", price: String(SUPPLIER_PRICE_PER_DOZEN[v.id as VarietyId]) }]));

export function NewPurchaseOrderForm({ suggestion }: { suggestion: Record<string, number> }) {
  const [state, action, pending] = useActionState<PurchaseFormState, FormData>(createPurchaseOrder, {});
  const [rows, setRows] = useState<Record<string, Row>>(empty);
  const [expectedAt, setExpectedAt] = useState("");
  const [note, setNote] = useState("");
  const [lastOk, setLastOk] = useState<string | undefined>();
  // Tras guardar con éxito, se limpia el formulario (una vez por cada confirmación nueva).
  if (state.ok && state.ok !== lastOk) {
    setLastOk(state.ok);
    setRows(empty());
    setExpectedAt("");
    setNote("");
  }

  const hasSuggestion = Object.values(suggestion).some((n) => n > 0);
  const set = (id: string, k: keyof Row, v: string) => setRows((r) => ({ ...r, [id]: { ...r[id], [k]: v } }));
  const fill = () =>
    setRows((r) => Object.fromEntries(Object.entries(r).map(([id, row]) => [id, { ...row, qty: suggestion[id] ? String(suggestion[id]) : "" }])));

  const totalUnits = Object.values(rows).reduce((a, r) => a + (Number(r.qty) || 0), 0);
  const totalCost = Object.values(rows).reduce((a, r) => a + Math.round(((Number(r.qty) || 0) * (Number(r.price) || 0)) / 12), 0);

  return (
    <form action={action} className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-stone-600">Cantidades en unidades (1 docena = 12). El precio es por docena y se puede cambiar.</p>
        {hasSuggestion && (
          <button type="button" onClick={fill} className="ml-auto rounded-xl border border-violet-700 px-3 py-2 text-sm font-semibold text-violet-800">
            Completar con lo que falta
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="py-2 font-semibold">Variedad</th>
              <th className="py-2 font-semibold">Unidades</th>
              <th className="py-2 font-semibold">Precio x docena</th>
              <th className="py-2 text-right font-semibold">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {VARIETIES.map((v) => {
              const r = rows[v.id];
              const q = Number(r.qty) || 0;
              return (
                <tr key={v.id}>
                  <td className="py-2 font-medium">{v.name}</td>
                  <td className="py-2">
                    <input
                      name={`qty_${v.id}`}
                      type="number"
                      min={0}
                      step={1}
                      inputMode="numeric"
                      placeholder="0"
                      value={r.qty}
                      onChange={(e) => set(v.id, "qty", e.target.value)}
                      aria-label={`Unidades de ${v.name}`}
                      className="w-24 rounded-lg border border-stone-300 px-2 py-1.5 text-center font-semibold"
                    />
                    {q > 0 && q % 6 === 0 && <span className="ml-2 text-xs text-stone-500">{unitsLabel(q)}</span>}
                  </td>
                  <td className="py-2">
                    <input
                      name={`price_${v.id}`}
                      type="number"
                      min={0}
                      step={100}
                      inputMode="numeric"
                      value={r.price}
                      onChange={(e) => set(v.id, "price", e.target.value)}
                      aria-label={`Precio por docena de ${v.name}`}
                      className="w-28 rounded-lg border border-stone-300 px-2 py-1.5"
                    />
                  </td>
                  <td className="py-2 text-right tabular-nums">{q > 0 ? formatMoney(Math.round((q * (Number(r.price) || 0)) / 12)) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t-2 border-stone-200 font-bold">
            <tr>
              <td className="py-2">Total</td>
              <td className="py-2">
                {totalUnits} u.{totalUnits > 0 && totalUnits % 6 === 0 ? ` · ${unitsLabel(totalUnits)}` : ""}
              </td>
              <td />
              <td className="py-2 text-right tabular-nums">{formatMoney(totalCost)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Entrega acordada <span className="font-normal text-stone-500">(opcional)</span>
          <input
            name="expectedAt"
            maxLength={80}
            value={expectedAt}
            onChange={(e) => setExpectedAt(e.target.value)}
            placeholder="Ej.: miércoles 23/12 a la mañana"
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 font-normal"
          />
        </label>
        <label className="text-sm font-semibold">
          Nota <span className="font-normal text-stone-500">(opcional)</span>
          <input
            name="note"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ej.: pagado por transferencia"
            className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 font-normal"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || totalUnits === 0} className="rounded-xl bg-brasa px-5 py-2.5 font-bold text-crema disabled:opacity-40">
          {pending ? "Guardando…" : "Registrar pedido al proveedor"}
        </button>
        {state.error && <p className="text-sm text-rose-700">{state.error}</p>}
        {state.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}
      </div>
    </form>
  );
}
