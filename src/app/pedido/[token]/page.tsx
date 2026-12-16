import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { pointName, varietyName } from "@/lib/config";
import { db } from "@/lib/db";
import { orders } from "@/lib/db/schema";
import { saleSettings } from "@/lib/env";
import { formatMoney, orderCode } from "@/lib/format";
import { orderTotals } from "@/lib/orders";
import { waLink } from "@/lib/phone";
import { unitsLabel } from "@/lib/pricing";
import { STATUS_META } from "@/lib/status";

// Página privada por token: que no la indexe nadie.
export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false } };

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const { token } = await params;
  const { nuevo } = await searchParams;
  if (!/^[A-Za-z0-9_-]{16}$/.test(token)) notFound();

  const order = await db.query.orders.findFirst({ where: eq(orders.token, token), with: { items: true } });
  if (!order) notFound();

  const s = saleSettings();
  const t = orderTotals(order);
  const meta = STATUS_META[order.status];
  const code = orderCode(order.id);
  const showDeposit = order.status === "esperando_sena";

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      {nuevo && (
        <p className="mb-6 rounded-2xl bg-emerald-100 p-4 font-semibold text-emerald-900">
          ¡Listo! Recibimos tu pedido. Guardá esta página para ver cómo avanza.
        </p>
      )}

      <section className="rounded-3xl bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-extrabold">Pedido {code}</h1>
          <span className={`rounded-full px-3 py-1 text-sm font-bold ${meta.tone}`}>{meta.label}</span>
        </div>
        <p className="mt-3 text-stone-700">{meta.customer}</p>

        <dl className="mt-6 grid gap-2 border-t border-stone-100 pt-5">
          {order.items.map((it) => (
            <div key={it.variety} className="flex justify-between">
              <dt>{varietyName(it.variety)}</dt>
              <dd className="font-semibold">{it.quantity}</dd>
            </div>
          ))}
          <div className="flex justify-between border-t border-stone-100 pt-2 text-stone-600">
            <dt>Cantidad</dt>
            <dd>
              {order.totalUnits} ({unitsLabel(order.totalUnits)})
            </dd>
          </div>
        </dl>

        <dl className="mt-5 grid gap-1 border-t border-stone-100 pt-5">
          <div className="flex justify-between">
            <dt>Empanadas</dt>
            <dd>{formatMoney(order.subtotal)}</dd>
          </div>
          {order.fulfillment === "delivery" && (
            <div className="flex justify-between">
              <dt>Envío</dt>
              <dd>{t.feePending ? "a cotizar" : formatMoney(t.fee ?? 0)}</dd>
            </div>
          )}
          <div className="flex justify-between text-xl font-extrabold">
            <dt>Total</dt>
            <dd>{formatMoney(t.total)}</dd>
          </div>
          {order.depositDue > 0 && (
            <div className="flex justify-between text-stone-700">
              <dt>Seña (50% de las empanadas)</dt>
              <dd>{formatMoney(order.depositDue)}</dd>
            </div>
          )}
          {order.depositPaid > 0 && (
            <div className="flex justify-between text-stone-700">
              <dt>Seña recibida</dt>
              <dd>{formatMoney(order.depositPaid)}</dd>
            </div>
          )}
          {order.status !== "cancelado" && (
            <div className="flex justify-between font-semibold">
              <dt>Saldo al recibir</dt>
              <dd>{formatMoney(t.balance)}</dd>
            </div>
          )}
        </dl>

        <div className="mt-5 grid gap-1 border-t border-stone-100 pt-5 text-stone-700">
          <p>
            <strong>{order.fulfillment === "delivery" ? "Delivery" : "Retiro"}</strong>
            {order.fulfillment === "delivery" ? ` a ${order.address} (sale de ${pointName(order.pickupPoint)})` : ` en ${pointName(order.pickupPoint)}`}
          </p>
          {s.deliveryDayLabel && <p>Entrega: {s.deliveryDayLabel}</p>}
          <p className="capitalize">Pago: {order.paymentMethod}</p>
        </div>
      </section>

      {showDeposit && (
        <section className="mt-6 rounded-3xl bg-brasa p-6 text-crema sm:p-8">
          <h2 className="font-display text-2xl font-extrabold">Cómo confirmar</h2>
          {order.paymentMethod === "transferencia" && s.transferAlias ? (
            <p className="mt-2">
              Transferí <strong>{formatMoney(t.depositPending)}</strong> al alias <strong className="select-all">{s.transferAlias}</strong>
              {s.transferHolder ? ` (a nombre de ${s.transferHolder})` : ""} y mandanos el comprobante.
            </p>
          ) : order.paymentMethod === "transferencia" ? (
            // Sin alias configurado todavía: se pasa por WhatsApp.
            <p className="mt-2">
              Escribinos por WhatsApp y te pasamos los datos para transferir la seña de{" "}
              <strong>{formatMoney(t.depositPending)}</strong>.
            </p>
          ) : (
            <p className="mt-2">
              Coordinamos por WhatsApp para que nos acerques la seña de <strong>{formatMoney(t.depositPending)}</strong>.
            </p>
          )}
          {s.whatsapp && (
            <a
              href={waLink(
                s.whatsapp,
                order.paymentMethod === "transferencia"
                  ? s.transferAlias
                    ? `¡Hola! Te mando el comprobante de la seña del pedido ${code} (${order.customerName}).`
                    : `¡Hola! ¿Me pasás los datos para transferir la seña del pedido ${code} (${order.customerName})?`
                  : `¡Hola! Quiero coordinar la seña en efectivo del pedido ${code} (${order.customerName}).`,
              )}
              className="mt-5 inline-block rounded-2xl bg-mostaza px-6 py-3 font-extrabold text-brasa"
            >
              Escribir por WhatsApp
            </a>
          )}
        </section>
      )}
    </main>
  );
}
