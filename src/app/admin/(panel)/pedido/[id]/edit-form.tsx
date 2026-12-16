"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { PICKUP_POINTS, PRICING, VARIETIES } from "@/lib/config";
import { formatMoney } from "@/lib/format";
import { quote, type Cart } from "@/lib/pricing";
import { updateOrder, type EditOrderState } from "../../../order-edit-actions";

type EditableOrder = {
  id: number;
  updatedAt: string;
  customerName: string;
  phone: string;
  pickupPoint: string;
  fulfillment: "retiro" | "delivery";
  address: string | null;
  notes: string | null;
  paymentMethod: "transferencia" | "efectivo";
  deliveryFee: number | null;
  depositWaived: boolean;
  depositPaid: number;
  items: Record<string, number>;
};

const input = "mt-1 w-full rounded-xl border border-stone-300 px-3 py-2";
const label = "text-sm font-semibold";

export function EditOrderForm({ order }: { order: EditableOrder }) {
  const [state, action, pending] = useActionState<EditOrderState, FormData>(updateOrder, {});
  // Controlados: si el servidor devuelve errores, lo cargado no se pierde.
  const [cart, setCart] = useState<Cart>(order.items as Cart);
  const [fulfillment, setFulfillment] = useState(order.fulfillment);
  const [fee, setFee] = useState(order.deliveryFee === null ? "" : String(order.deliveryFee));
  const [f, setF] = useState({
    name: order.customerName,
    phone: order.phone.replace(/^549/, ""),
    pickupPoint: order.pickupPoint,
    address: order.address ?? "",
    paymentMethod: order.paymentMethod,
    notes: order.notes ?? "",
  });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const q = quote(cart);
  const deposit = order.depositWaived ? 0 : Math.ceil(q.subtotal * PRICING.depositRate);
  const feeNum = fulfillment === "delivery" && fee !== "" ? Number(fee) : 0;
  const balance = Math.max(0, q.subtotal + feeNum - order.depositPaid);
  const e = state.errors ?? {};

  return (
    <form action={action} className="mt-5 grid gap-6">
      <input type="hidden" name="id" value={order.id} />
      <input type="hidden" name="updatedAt" value={order.updatedAt} />

      <fieldset>
        <legend className="font-semibold">Empanadas</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {VARIETIES.map((v) => (
            <label key={v.id} className="flex items-center justify-between gap-3 rounded-xl bg-masa/60 px-3 py-2">
              <span>{v.name}</span>
              <input
                name={`qty_${v.id}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={PRICING.maxUnits}
                value={cart[v.id] ?? 0}
                onChange={(ev) => setCart((c) => ({ ...c, [v.id]: Math.max(0, Number.parseInt(ev.target.value || "0", 10) || 0) }))}
                className="w-20 rounded-lg border border-stone-300 px-2 py-1.5 text-center font-semibold"
              />
            </label>
          ))}
        </div>
        <p className={`mt-2 text-sm ${q.isValid ? "text-stone-600" : "text-rose-700"}`}>
          {q.units} unidades
          {q.missingToStep > 0 && q.units > 0 ? ` · faltan ${q.missingToStep} para completar la media docena` : ""}
          {q.promo ? " · promo aplicada" : ""}
        </p>
        {e.items && <p className="text-sm text-rose-700">{e.items}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Nombre
          <input name="name" value={f.name} onChange={(ev) => set("name", ev.target.value)} className={input} />
          {e.name && <span className="block text-rose-700">{e.name}</span>}
        </label>
        <label className={label}>
          WhatsApp
          <input name="phone" type="tel" value={f.phone} onChange={(ev) => set("phone", ev.target.value)} className={input} />
          {e.phone && <span className="block text-rose-700">{e.phone}</span>}
        </label>
        <label className={label}>
          Modalidad
          <select name="fulfillment" value={fulfillment} onChange={(ev) => setFulfillment(ev.target.value as "retiro" | "delivery")} className={input}>
            <option value="retiro">Retiro</option>
            <option value="delivery">Delivery</option>
          </select>
        </label>
        <label className={label}>
          Punto de entrega
          <select name="pickupPoint" value={f.pickupPoint} onChange={(ev) => set("pickupPoint", ev.target.value)} className={input}>
            {PICKUP_POINTS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {fulfillment === "delivery" && (
          <>
            <label className={`${label} sm:col-span-2`}>
              Dirección
              <input name="address" value={f.address} onChange={(ev) => set("address", ev.target.value)} className={input} />
              {e.address && <span className="block text-rose-700">{e.address}</span>}
            </label>
            <label className={label}>
              Costo de envío <span className="font-normal text-stone-500">(vacío = a cotizar)</span>
              <input name="deliveryFee" type="number" min={0} step={100} value={fee} onChange={(ev) => setFee(ev.target.value)} className={input} />
              {e.deliveryFee && <span className="block text-rose-700">{e.deliveryFee}</span>}
            </label>
          </>
        )}
        <label className={label}>
          Pago
          <select name="paymentMethod" value={f.paymentMethod} onChange={(ev) => set("paymentMethod", ev.target.value)} className={input}>
            <option value="transferencia">Transferencia</option>
            <option value="efectivo">Efectivo</option>
          </select>
        </label>
        <label className={`${label} sm:col-span-2`}>
          Notas
          <textarea name="notes" rows={2} maxLength={500} value={f.notes} onChange={(ev) => set("notes", ev.target.value)} className={input} />
        </label>
      </div>

      <dl className="grid grid-cols-2 gap-2 rounded-xl bg-stone-50 p-4 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-stone-500">Empanadas</dt>
          <dd className="font-semibold">{formatMoney(q.subtotal)}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Seña</dt>
          <dd className="font-semibold">{order.depositWaived ? "Sin seña" : `${formatMoney(order.depositPaid)} / ${formatMoney(deposit)}`}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Envío</dt>
          <dd className="font-semibold">{fulfillment === "retiro" ? "Retira" : fee === "" ? "a cotizar" : formatMoney(feeNum)}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Saldo</dt>
          <dd className="font-semibold">{formatMoney(balance)}</dd>
        </div>
      </dl>

      {e.form && <p className="rounded-xl bg-rose-100 p-3 text-rose-900">{e.form}</p>}

      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending || !q.isValid} className="rounded-xl bg-brasa px-5 py-3 font-bold text-crema disabled:opacity-40">
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
        <Link href={`/admin#pedido-${order.id}`} className="rounded-xl bg-stone-100 px-5 py-3 font-semibold">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
