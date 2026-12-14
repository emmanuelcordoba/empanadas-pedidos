import { notFound } from "next/navigation";
import { PICKUP_POINTS, varietyName, VARIETIES } from "@/lib/config";
import { requireAdmin } from "@/lib/auth";
import { saleSettings } from "@/lib/env";
import { formatMoney, orderCode } from "@/lib/format";
import { orderTotals } from "@/lib/orders";
import { formatPhone } from "@/lib/phone";
import { getAllOrders } from "@/lib/queries";
import { PrintButton } from "./print-button";

/**
 * Hoja de ruta del cadete de un punto: qué empanadas llevar, a quién entregar y cuánto cobrar.
 * Incluye solo pedidos confirmados (con seña); los entregados quedan tachados para control.
 */
export default async function RouteSheet({ params }: { params: Promise<{ punto: string }> }) {
  await requireAdmin();
  const { punto } = await params;
  const point = PICKUP_POINTS.find((p) => p.id === punto);
  if (!point) notFound();

  const { deliveryDayLabel } = saleSettings();
  const all = await getAllOrders();
  const list = all
    .filter((o) => o.pickupPoint === point.id && (o.status === "confirmado" || o.status === "entregado"))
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

      <section className="overflow-x-auto rounded-2xl bg-white p-4 shadow-sm print:shadow-none">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="py-2">✓</th>
              <th className="py-2">Pedido</th>
              <th className="py-2">Cliente</th>
              <th className="py-2">Entrega</th>
              <th className="py-2">Empanadas</th>
              <th className="py-2 text-right">Cobrar</th>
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
                  <td className="py-2 font-semibold">{orderCode(o.id)}</td>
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
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="py-4 text-stone-500">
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
