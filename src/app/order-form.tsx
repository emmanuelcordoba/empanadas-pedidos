"use client";

import { useActionState, useState } from "react";
import { PICKUP_POINTS, PRICING, VARIETIES, type VarietyId } from "@/lib/config";
import { formatMoney } from "@/lib/format";
import { quote, unitsLabel, type Cart } from "@/lib/pricing";
import { createOrder, type OrderFormState } from "./actions";

type Fields = {
  name: string;
  phone: string;
  pickupPoint: string;
  fulfillment: "retiro" | "delivery";
  address: string;
  paymentMethod: string;
  notes: string;
};

const initialFields: Fields = {
  name: "",
  phone: "",
  pickupPoint: "",
  fulfillment: "retiro",
  address: "",
  paymentMethod: "",
  notes: "",
};

export function OrderForm() {
  const [state, formAction, pending] = useActionState<OrderFormState, FormData>(createOrder, {});
  // Campos controlados: React 19 resetea los no controlados tras la acción, y queremos
  // conservar lo cargado cuando el servidor devuelve errores.
  const [cart, setCart] = useState<Cart>({});
  const [f, setF] = useState<Fields>(initialFields);
  const q = quote(cart);
  const errors = state.errors ?? {};

  const setQty = (id: VarietyId, next: number) =>
    setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(PRICING.maxUnits, next)) }));
  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => setF((prev) => ({ ...prev, [key]: value }));

  return (
    <form action={formAction} className="grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
      <div className="grid gap-8">
        <section aria-labelledby="variedades" className="rounded-3xl bg-white p-5 shadow-sm sm:p-7">
          <h2 id="variedades" className="font-display text-2xl font-extrabold">
            1. Elegí tus empanadas
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            Podés mezclar variedades. Se arma de a media docena (6, 12, 18…).
          </p>
          <ul className="mt-5 divide-y divide-stone-100">
            {VARIETIES.map((v) => {
              const qty = cart[v.id] ?? 0;
              return (
                <li key={v.id} className="flex items-center justify-between gap-4 py-3">
                  <label htmlFor={`qty_${v.id}`} className="text-lg font-medium">
                    {v.name}
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQty(v.id, qty - 1)}
                      disabled={qty === 0}
                      aria-label={`Quitar una de ${v.name}`}
                      className="size-11 rounded-full border border-stone-300 text-xl font-bold disabled:opacity-30"
                    >
                      −
                    </button>
                    <input
                      id={`qty_${v.id}`}
                      name={`qty_${v.id}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={PRICING.maxUnits}
                      value={qty}
                      onChange={(e) => setQty(v.id, Number.parseInt(e.target.value || "0", 10) || 0)}
                      className="w-14 rounded-xl border border-stone-200 py-2 text-center text-lg font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() => setQty(v.id, qty + 1)}
                      aria-label={`Agregar una de ${v.name}`}
                      className="size-11 rounded-full bg-brasa text-xl font-bold text-crema"
                    >
                      +
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {errors.items && <p className="mt-3 font-medium text-rose-700">{errors.items}</p>}
        </section>

        <section aria-labelledby="entrega" className="rounded-3xl bg-white p-5 shadow-sm sm:p-7">
          <h2 id="entrega" className="font-display text-2xl font-extrabold">
            2. ¿Cómo lo recibís?
          </h2>

          <fieldset className="mt-5">
            <legend className="font-semibold">Modalidad</legend>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(["retiro", "delivery"] as const).map((opt) => (
                <label
                  key={opt}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border-2 px-4 py-3 font-semibold ${
                    f.fulfillment === opt ? "border-brasa bg-brasa text-crema" : "border-stone-200"
                  }`}
                >
                  <input
                    type="radio"
                    name="fulfillment"
                    value={opt}
                    checked={f.fulfillment === opt}
                    onChange={() => set("fulfillment", opt)}
                    className="sr-only"
                  />
                  {opt === "retiro" ? "Retiro" : "Delivery"}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-5">
            <legend className="font-semibold">
              {f.fulfillment === "retiro" ? "Punto de retiro" : "Punto de retiro más cercano a tu casa"}
            </legend>
            {f.fulfillment === "delivery" && (
              <p className="text-sm text-stone-600">El envío sale desde ahí; con eso calculamos el costo.</p>
            )}
            <div className="mt-2 grid grid-cols-2 gap-3">
              {PICKUP_POINTS.map((p) => (
                <label
                  key={p.id}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border-2 px-4 py-3 text-center font-semibold ${
                    f.pickupPoint === p.id ? "border-mostaza bg-mostaza/20" : "border-stone-200"
                  }`}
                >
                  <input
                    type="radio"
                    name="pickupPoint"
                    value={p.id}
                    checked={f.pickupPoint === p.id}
                    onChange={() => set("pickupPoint", p.id)}
                    className="sr-only"
                  />
                  {p.name}
                </label>
              ))}
            </div>
            {errors.pickupPoint && <p className="mt-2 text-sm text-rose-700">{errors.pickupPoint}</p>}
          </fieldset>

          {f.fulfillment === "delivery" && (
            <div className="mt-5">
              <label htmlFor="address" className="font-semibold">
                Dirección de entrega
              </label>
              <input
                id="address"
                name="address"
                value={f.address}
                onChange={(e) => set("address", e.target.value)}
                placeholder="Calle, número, barrio, referencias"
                autoComplete="street-address"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3"
              />
              <p className="mt-1 text-sm text-stone-600">Te pasamos el costo del envío por WhatsApp antes de confirmar.</p>
              {errors.address && <p className="mt-1 text-sm text-rose-700">{errors.address}</p>}
            </div>
          )}
        </section>

        <section aria-labelledby="datos" className="rounded-3xl bg-white p-5 shadow-sm sm:p-7">
          <h2 id="datos" className="font-display text-2xl font-extrabold">
            3. Tus datos
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className="font-semibold">
                Nombre
              </label>
              <input
                id="name"
                name="name"
                value={f.name}
                onChange={(e) => set("name", e.target.value)}
                autoComplete="name"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3"
              />
              {errors.name && <p className="mt-1 text-sm text-rose-700">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="phone" className="font-semibold">
                WhatsApp
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                value={f.phone}
                onChange={(e) => set("phone", e.target.value)}
                placeholder="381 5551234"
                autoComplete="tel"
                className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3"
              />
              {errors.phone && <p className="mt-1 text-sm text-rose-700">{errors.phone}</p>}
            </div>
          </div>

          <fieldset className="mt-5">
            <legend className="font-semibold">¿Cómo pagás?</legend>
            <p className="text-sm text-stone-600">Se confirma con una seña del 50%.</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(["transferencia", "efectivo"] as const).map((opt) => (
                <label
                  key={opt}
                  className={`flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border-2 px-4 py-3 font-semibold capitalize ${
                    f.paymentMethod === opt ? "border-mostaza bg-mostaza/20" : "border-stone-200"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={opt}
                    checked={f.paymentMethod === opt}
                    onChange={() => set("paymentMethod", opt)}
                    className="sr-only"
                  />
                  {opt}
                </label>
              ))}
            </div>
            {errors.paymentMethod && <p className="mt-2 text-sm text-rose-700">{errors.paymentMethod}</p>}
          </fieldset>

          <div className="mt-5">
            <label htmlFor="notes" className="font-semibold">
              Comentarios <span className="font-normal text-stone-500">(opcional)</span>
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={2}
              maxLength={500}
              value={f.notes}
              onChange={(e) => set("notes", e.target.value)}
              className="mt-2 w-full rounded-xl border border-stone-300 px-4 py-3"
            />
          </div>

          {/* Honeypot anti-bots: oculto para personas y lectores de pantalla. */}
          <div aria-hidden="true" className="absolute -left-[9999px]">
            <label htmlFor="website">No completar</label>
            <input id="website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
        </section>
      </div>

      <aside className="rounded-3xl bg-brasa p-6 text-crema shadow-lg lg:sticky lg:top-6">
        <h2 className="font-display text-2xl font-extrabold">Tu pedido</h2>
        <dl className="mt-4 grid gap-2">
          {VARIETIES.filter((v) => (cart[v.id] ?? 0) > 0).map((v) => (
            <div key={v.id} className="flex justify-between">
              <dt>{v.name}</dt>
              <dd className="font-semibold">{cart[v.id]}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 border-t border-crema/20 pt-4">
          <p className="text-lg font-semibold">
            {q.units} unidades{q.units > 0 && q.missingToStep === 0 ? ` · ${unitsLabel(q.units)}` : ""}
          </p>
          {q.units > 0 && q.missingToStep > 0 && (
            <p className="mt-1 text-mostaza">Sumá {q.missingToStep} más para completar la media docena.</p>
          )}
          {q.isValid && !q.promo && q.missingToPromo <= 12 && (
            <p className="mt-1 text-sm text-crema/80">
              Con {q.missingToPromo} más llegás a la promo de {formatMoney(PRICING.promoDozen)} la docena.
            </p>
          )}
          {q.promo && (
            <p className="mt-2 inline-block rounded-full bg-mostaza px-3 py-1 text-sm font-bold text-brasa">
              Promo aplicada: {formatMoney(PRICING.promoDozen)} la docena
            </p>
          )}
        </div>
        <dl className="mt-4 grid gap-1">
          <div className="flex justify-between text-2xl font-extrabold">
            <dt>Total</dt>
            <dd>{formatMoney(q.subtotal)}</dd>
          </div>
          {f.fulfillment === "delivery" && <p className="text-sm text-crema/80">+ envío a cotizar</p>}
          <div className="flex justify-between text-crema/90">
            <dt>Seña (50%)</dt>
            <dd>{formatMoney(q.deposit)}</dd>
          </div>
        </dl>
        {errors.form && <p className="mt-4 rounded-xl bg-rose-100 p-3 text-rose-900">{errors.form}</p>}
        <button
          type="submit"
          disabled={pending || !q.isValid}
          className="mt-6 w-full rounded-2xl bg-mostaza py-4 text-lg font-extrabold text-brasa disabled:opacity-40"
        >
          {pending ? "Enviando…" : "Hacer pedido"}
        </button>
      </aside>
    </form>
  );
}
