import { pointName, varietyName } from "@/lib/config";
import type { OrderWithItems } from "@/lib/db/schema";
import { formatDateTime, formatMoney, orderCode } from "@/lib/format";
import { orderTotals } from "@/lib/orders";
import { formatPhone, waLink } from "@/lib/phone";
import { STATUS_META } from "@/lib/status";
import Link from "next/link";
import { changeStatus, confirmWithoutDeposit, registerDeposit, setDeliveryFee } from "../actions";

const btn = "min-h-10 rounded-xl px-3 py-2 text-sm font-semibold";

function customerMessage(o: OrderWithItems, link: string, deliveryDay: string): string {
  const t = orderTotals(o);
  const code = orderCode(o.id);
  switch (o.status) {
    case "esperando_sena":
      return [
        `¡Hola ${o.customerName}! Tu pedido ${code}:`,
        `Empanadas ${formatMoney(o.subtotal)}${o.fulfillment === "delivery" ? ` + envío ${formatMoney(t.fee ?? 0)}` : ""} = ${formatMoney(t.total)}.`,
        `Para confirmarlo, la seña es de ${formatMoney(t.depositPending)}.`,
        `Detalle y datos de pago: ${link}`,
      ].join("\n");
    case "confirmado":
      return `¡Hola ${o.customerName}! Tu pedido ${code} está confirmado.${deliveryDay ? ` Entrega: ${deliveryDay}.` : ""} Saldo a abonar: ${formatMoney(t.balance)}. ${link}`;
    case "listo":
      return `¡Hola ${o.customerName}! Tu pedido ${code} ya está listo para entregar. ¿Coordinamos la ${o.fulfillment === "delivery" ? "entrega" : "retiro"}? Saldo a abonar: ${formatMoney(t.balance)}. ${link}`;
    default:
      return `¡Hola ${o.customerName}! Te escribo por tu pedido ${code}: ${link}`;
  }
}

export function OrderCard({
  order: o,
  origin,
  deliveryDay,
  stockShortage = [],
}: {
  order: OrderWithItems;
  origin: string;
  deliveryDay: string;
  /** Variedades que no alcanzan con el stock disponible (solo pedidos sin confirmar). */
  stockShortage?: { name: string; missing: number }[];
}) {
  const t = orderTotals(o);
  const meta = STATUS_META[o.status];
  const link = `${origin}/pedido/${o.token}`;

  return (
    <article id={`pedido-${o.id}`} className="scroll-mt-4 rounded-2xl bg-white p-4 shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-xl font-extrabold">
            {orderCode(o.id)} · {o.customerName}
          </h3>
          <p className="text-sm text-stone-600">
            {formatDateTime(o.createdAt)} ·{" "}
            <a href={waLink(o.phone)} className="underline" target="_blank" rel="noreferrer">
              {formatPhone(o.phone)}
            </a>
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${meta.tone}`}>{meta.label}</span>
      </header>

      <p className="mt-3 text-sm">
        <strong>{o.fulfillment === "delivery" ? "Delivery" : "Retiro"}</strong> · {pointName(o.pickupPoint)}
        {o.address && <span className="block text-stone-700">{o.address}</span>}
      </p>

      <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
        {o.items.map((it) => (
          <li key={it.variety} className="rounded-lg bg-masa px-2 py-0.5">
            {it.quantity} {varietyName(it.variety)}
          </li>
        ))}
      </ul>

      {o.notes && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm">“{o.notes}”</p>}

      {stockShortage.length > 0 && (
        <p className="mt-2 rounded-lg bg-rose-50 p-2 text-sm text-rose-900">
          Stock insuficiente: {stockShortage.map((s) => `${s.name} (faltan ${s.missing})`).join(", ")}. Podés confirmar igual; el stock queda en negativo.
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-stone-500">Empanadas</dt>
          <dd className="font-semibold">{formatMoney(o.subtotal)}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Envío</dt>
          <dd className="font-semibold">{o.fulfillment === "retiro" ? "Retira" : t.feePending ? "—" : formatMoney(t.fee ?? 0)}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Seña ({o.paymentMethod})</dt>
          <dd className="font-semibold">
            {o.depositDue === 0 && o.status !== "esperando_sena" ? "Sin seña" : `${formatMoney(o.depositPaid)} / ${formatMoney(o.depositDue)}`}
          </dd>
        </div>
        <div>
          <dt className="text-stone-500">Saldo</dt>
          <dd className="font-semibold">{formatMoney(t.balance)}</dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-stone-100 pt-3">
        {o.fulfillment === "delivery" && (o.status === "a_cotizar" || o.status === "esperando_sena") && (
          <form action={setDeliveryFee} className="flex items-end gap-2">
            <input type="hidden" name="id" value={o.id} />
            <label className="text-sm">
              <span className="block text-stone-500">Costo de envío</span>
              <input
                name="fee"
                type="number"
                min={0}
                step={100}
                required
                defaultValue={o.deliveryFee ?? ""}
                className="w-28 rounded-lg border border-stone-300 px-2 py-2"
              />
            </label>
            <button type="submit" className={`${btn} bg-sky-700 text-white`}>
              {o.status === "a_cotizar" ? "Cotizar" : "Actualizar"}
            </button>
          </form>
        )}

        {o.status === "esperando_sena" && (
          <form action={registerDeposit} className="flex items-end gap-2">
            <input type="hidden" name="id" value={o.id} />
            <label className="text-sm">
              <span className="block text-stone-500">Seña recibida</span>
              <input
                name="paid"
                type="number"
                min={0}
                step={50}
                required
                defaultValue={o.depositDue}
                className="w-28 rounded-lg border border-stone-300 px-2 py-2"
              />
            </label>
            <button type="submit" className={`${btn} bg-emerald-700 text-white`}>
              Confirmar
            </button>
          </form>
        )}
        {o.status === "esperando_sena" && (
          <form action={confirmWithoutDeposit}>
            <input type="hidden" name="id" value={o.id} />
            <button type="submit" className={`${btn} border border-emerald-700 text-emerald-800`}>
              Confirmar sin seña
            </button>
          </form>
        )}

        {o.status === "confirmado" && (
          <>
            <StatusButton id={o.id} to="listo" className="bg-violet-700 text-white">
              Listo para entregar
            </StatusButton>
            <StatusButton id={o.id} to="entregado" className="bg-stone-100">
              Entregado
            </StatusButton>
          </>
        )}
        {o.status === "listo" && (
          <>
            <StatusButton id={o.id} to="entregado" className="bg-brasa text-crema">
              Marcar entregado
            </StatusButton>
            <StatusButton id={o.id} to="confirmado" className="bg-stone-100">
              Volver a confirmado
            </StatusButton>
          </>
        )}
        {o.status === "entregado" && (
          <StatusButton id={o.id} to="listo" className="bg-stone-100">
            Deshacer entrega
          </StatusButton>
        )}
        {o.status === "cancelado" && (
          <StatusButton id={o.id} to={o.fulfillment === "delivery" && o.deliveryFee === null ? "a_cotizar" : "esperando_sena"} className="bg-stone-100">
            Reactivar
          </StatusButton>
        )}

        <div className="ml-auto flex flex-wrap gap-2">
          {o.status !== "entregado" && (
            <Link href={`/admin/pedido/${o.id}`} className={`${btn} bg-stone-100`}>
              Editar
            </Link>
          )}
          <a
            href={waLink(o.phone, customerMessage(o, link, deliveryDay))}
            target="_blank"
            rel="noreferrer"
            className={`${btn} bg-emerald-50 text-emerald-900`}
          >
            WhatsApp
          </a>
          {o.status !== "cancelado" && o.status !== "entregado" && (
            <StatusButton id={o.id} to="cancelado" className="text-rose-700 hover:bg-rose-50">
              Cancelar
            </StatusButton>
          )}
        </div>
      </div>
    </article>
  );
}

function StatusButton({ id, to, className, children }: { id: number; to: string; className: string; children: React.ReactNode }) {
  return (
    <form action={changeStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={`${btn} ${className}`}>
        {children}
      </button>
    </form>
  );
}
