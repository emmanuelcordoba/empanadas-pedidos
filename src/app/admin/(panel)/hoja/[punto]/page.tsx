import { notFound } from "next/navigation";
import { PICKUP_POINTS, varietyName, VARIETIES } from "@/lib/config";
import { requirePointAccess } from "@/lib/auth";
import { saleSettings } from "@/lib/env";
import { formatMoney, orderCode } from "@/lib/format";
import { orderTotals } from "@/lib/orders";
import { formatPhone } from "@/lib/phone";
import { getAllOrders } from "@/lib/queries";
import { toggleDelivered } from "../../../actions";
import { PrintButton } from "./print-button";
import { STATUS_META } from "@/lib/status";
import type { OrderStatus } from "@/lib/status";

function StatusBadge({ status }: { status: OrderStatus }) {
  if (status === "entregado") return null;
  return <span className={`ml-2 inline-block rounded-full px-2 py-0.5 align-middle text-xs font-bold ${STATUS_META[status].tone}`}>{STATUS_META[status].label}</span>;
}

/**
 * Hoja de ruta del cadete de un punto: qué empanadas llevar, a quién entregar y cuánto cobrar.
 * Incluye pedidos confirmados y listos (primero los listos); los entregados quedan tachados para control.
 */
export default async function RouteSheet({ params }: { params: Promise<{ punto: string }> }) {
  const { punto } = await params;
  const point = PICKUP_POINTS.find((p) => p.id === punto);
  if (!point) notFound();
  await requirePointAccess(point.id);

  const { deliveryDayLabel } = saleSettings();
  const all = await getAllOrders();
  const list = all
    .filter((o) => o.pickupPoint === point.id && (o.status === "confirmado" || o.status === "listo" || o.status === "entregado"))
    .sort((a, b) => Number(a.fulfillment === "delivery") - Number(b.fulfillment === "delivery") || a.id - b.id);

  const totals = VARIETIES.map((v) => ({
    name: v.name,
    qty: list.flatMap((o) => o.items).filter((it) => it.variety === v.id).reduce((a, it) => a + it.quantity, 0),
  })).filter((r) => r.qty > 0);
  const totalUnits = totals.reduce((a, r) => a + r.qty, 0);
  const toCollect = list.filter((o) => o.status !== "entregado").reduce((a, o) => a + orderTotals(o).balance, 0);
  const pendingCount = all.filter((o) => o.pickupPoint === point.id && (o.status === "esperando_sena" || o.status === "a_cotizar")).length;

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Hoja de ruta · {point.name}</h1>
          <p className="text-stone-600">
            {deliveryDayLabel} · {list.length} pedidos · {totalUnits} empanadas · a cobrar {formatMoney(toCollect)}
          </p>
        </div>
        <PrintButton />
      </header>

      {pendingCount > 0 && (
        <p className="no-print rounded-xl bg-amber-100 p-3 text-amber-900">
          Hay {pendingCount} pedido(s) de este punto sin seña o sin cotizar: no figuran en la hoja.
        </p>
      )}

      <section className="rounded-2xl bg-white p-4 shadow-sm print:shadow-none">
        <h2 className="font-semibold">Llevar</h2>
        <ul className="mt-2 flex flex-wrap gap-2">
          {totals.map((r) => (
            <li key={r.name} className="rounded-lg bg-masa px-3 py-1">
              <strong>{r.qty}</strong> {r.name}
            </li>
          ))}
        </ul>
      </section>

      {/* Celular: tarjetas (los cadetes la usan en la calle). */}
      <section className="grid gap-3 sm:hidden print:hidden">
        {list.length === 0 && <p className="text-stone-500">Todavía no hay pedidos confirmados para este punto.</p>}
        {list.map((o) => {
          const t = orderTotals(o);
          const done = o.status === "entregado";
          return (
            <article key={o.id} className={`rounded-2xl bg-white p-4 shadow-sm ${done ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg font-extrabold">
                    {orderCode(o.id)} · {o.customerName}
                  </p>
                  <div className="-ml-2 mb-1">
                    <StatusBadge status={o.status} />
                  </div>
                  <a href={`tel:+${o.phone}`} className="text-sm text-stone-600 underline">
                    {formatPhone(o.phone)}
                  </a>
                </div>
                <p className="text-right">
                  <span className="block text-xs text-stone-500">Cobrar</span>
                  <span className="text-lg font-extrabold tabular-nums">{formatMoney(t.balance)}</span>
                </p>
              </div>
              <p className="mt-2 text-sm">
                {o.fulfillment === "delivery" ? (
                  <>
                    <strong>Delivery:</strong> {o.address}
                  </>
                ) : (
                  <strong>Retira en el punto</strong>
                )}
              </p>
              <p className="mt-1 text-sm">{o.items.map((it) => `${it.quantity} ${varietyName(it.variety)}`).join(", ")}</p>
              {o.notes && <p className="mt-1 text-sm text-stone-500 italic">{o.notes}</p>}
              <form action={toggleDelivered} className="mt-3">
                <input type="hidden" name="id" value={o.id} />
                <input type="hidden" name="delivered" value={done ? "0" : "1"} />
                <button
                  type="submit"
                  className={`min-h-11 w-full rounded-xl font-semibold ${done ? "bg-stone-100 text-stone-700" : "bg-brasa text-crema"}`}
                >
                  {done ? "Entregado ✓ · Deshacer" : "Marcar entregado"}
                </button>
              </form>
            </article>
          );
        })}
      </section>

      <section className="hidden overflow-x-auto rounded-2xl bg-white p-4 shadow-sm sm:block print:block print:shadow-none">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="py-2">✓</th>
              <th className="py-2">Pedido</th>
              <th className="py-2">Cliente</th>
              <th className="py-2">Entrega</th>
              <th className="py-2">Empanadas</th>
              <th className="py-2 text-right">Cobrar</th>
              <th className="no-print py-2" aria-label="Acción"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 align-top">
            {list.map((o) => {
              const t = orderTotals(o);
              const done = o.status === "entregado";
              return (
                <tr key={o.id} className={done ? "text-stone-400 line-through" : ""}>
                  <td className="py-2">
                    <span className="inline-block size-5 rounded border border-stone-400 text-center leading-5">{done ? "✓" : ""}</span>
                  </td>
                  <td className="py-2 font-semibold">
                    {orderCode(o.id)}
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="py-2">
                    {o.customerName}
                    <span className="block text-stone-500">{formatPhone(o.phone)}</span>
                  </td>
                  <td className="py-2">
                    {o.fulfillment === "delivery" ? (
                      <>
                        <strong>Delivery</strong>
                        <span className="block">{o.address}</span>
                      </>
                    ) : (
                      "Retira"
                    )}
                    {o.notes && <span className="block text-stone-500 italic">{o.notes}</span>}
                  </td>
                  <td className="py-2">{o.items.map((it) => `${it.quantity} ${varietyName(it.variety)}`).join(", ")}</td>
                  <td className="py-2 text-right font-semibold tabular-nums">{formatMoney(t.balance)}</td>
                  <td className="no-print py-2 pl-3 text-right no-underline">
                    <form action={toggleDelivered}>
                      <input type="hidden" name="id" value={o.id} />
                      <input type="hidden" name="delivered" value={done ? "0" : "1"} />
                      <button
                        type="submit"
                        className={`min-h-10 rounded-xl px-3 py-2 text-sm font-semibold whitespace-nowrap ${done ? "bg-stone-100 text-stone-700" : "bg-brasa text-crema"}`}
                      >
                        {done ? "Deshacer" : "Entregado"}
                      </button>
                    </form>
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr>
                <td colSpan={7} className="py-4 text-stone-500">
                  Todavía no hay pedidos confirmados para este punto.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
