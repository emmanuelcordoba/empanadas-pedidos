import { requireAdmin } from "@/lib/auth";
import { varietyName } from "@/lib/config";
import type { PurchaseOrderWithItems } from "@/lib/db/schema";
import { formatDateTime, formatMoney } from "@/lib/format";
import { unitsLabel } from "@/lib/pricing";
import { dozensShort, incomingItems, purchaseTotals } from "@/lib/purchase";
import { getAllOrders, getPurchaseOrders, getStockMovements, getUserNames } from "@/lib/queries";
import { computeStock, suggestPurchase } from "@/lib/stock";
import { receivePurchaseOrder, setPurchaseOrderCancelled, undoPurchaseReception } from "../../purchase-actions";
import { NewPurchaseOrderForm } from "./new-po-form";

const STATUS = {
  pendiente: { label: "Pendiente de entrega", tone: "bg-amber-100 text-amber-900" },
  recibido: { label: "Recibido", tone: "bg-emerald-100 text-emerald-900" },
  cancelado: { label: "Cancelado", tone: "bg-rose-100 text-rose-900" },
} as const;

const btn = "min-h-10 rounded-xl px-3 py-2 text-sm font-semibold";
const qtyLabel = (n: number) => (n % 6 === 0 && n > 0 ? `${unitsLabel(n)} (${n} u.)` : `${n} u.`);

export default async function SupplierPage() {
  await requireAdmin();
  const [pos, movements, orders, names] = await Promise.all([getPurchaseOrders(), getStockMovements(), getAllOrders(), getUserNames()]);
  const stock = computeStock(movements, orders, incomingItems(pos));
  const suggestion = suggestPurchase(stock.rows);
  const sorted = [...pos].sort((a, b) => Number(a.status !== "pendiente") - Number(b.status !== "pendiente") || b.id - a.id);

  return (
    <div className="grid gap-6">
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h1 className="font-display text-2xl font-extrabold">Nuevo pedido al proveedor</h1>
        <div className="mt-3">
          <NewPurchaseOrderForm suggestion={suggestion} />
        </div>
      </section>

      <section className="grid gap-3">
        <h2 className="font-display text-xl font-extrabold">Pedidos al proveedor</h2>
        {sorted.length === 0 && <p className="text-stone-600">Todavía no registraste pedidos al proveedor.</p>}
        {sorted.map((po) => (
          <PurchaseCard key={po.id} po={po} names={names} />
        ))}
      </section>
    </div>
  );
}

function PurchaseCard({ po, names }: { po: PurchaseOrderWithItems; names: Record<number, string> }) {
  const t = purchaseTotals(po);
  const meta = STATUS[po.status];
  const pending = po.status === "pendiente";

  return (
    <article id={`proveedor-${po.id}`} className="rounded-2xl bg-white p-4 shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-xl font-extrabold">Pedido #{po.id}</h3>
          <p className="text-sm text-stone-600">
            {formatDateTime(po.createdAt)}
            {po.createdBy && names[po.createdBy] ? ` · ${names[po.createdBy]}` : ""}
            {po.expectedAt ? ` · Entrega: ${po.expectedAt}` : ""}
          </p>
          {po.note && <p className="mt-1 text-sm text-stone-700">“{po.note}”</p>}
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${meta.tone}`}>{meta.label}</span>
      </header>

      {/* Pendiente: la tabla es a la vez el formulario de recepción (se ajusta lo que llegó). */}
      <form action={receivePurchaseOrder} className="mt-3">
        <input type="hidden" name="id" value={po.id} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-stone-500">
              <tr>
                <th className="py-1.5 font-semibold">Variedad</th>
                <th className="py-1.5 text-right font-semibold">Encargado</th>
                <th className="py-1.5 text-right font-semibold">{pending ? "Llegó" : "Recibido"}</th>
                <th className="py-1.5 text-right font-semibold">Precio x doc.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {po.items.map((it) => (
                <tr key={it.variety}>
                  <td className="py-1.5 font-medium">{varietyName(it.variety)}</td>
                  <td className="py-1.5 text-right tabular-nums">{dozensShort(it.quantity)} doc.</td>
                  <td className="py-1.5 text-right tabular-nums">
                    {pending ? (
                      <span className="inline-flex items-center gap-1">
                        <input
                          name={`recv_doc_${it.variety}`}
                          type="number"
                          min={0}
                          step={0.5}
                          inputMode="decimal"
                          defaultValue={it.quantity / 12}
                          aria-label={`Docenas recibidas de ${varietyName(it.variety)}`}
                          className="w-20 rounded-lg border border-stone-300 px-2 py-1 text-center"
                        />
                        <span className="text-xs text-stone-500">doc.</span>
                      </span>
                    ) : po.status === "recibido" ? (
                      <span className={it.receivedQuantity !== it.quantity ? "font-bold text-rose-700" : ""}>
                        {it.receivedQuantity === null ? "–" : `${dozensShort(it.receivedQuantity)} doc.`}
                      </span>
                    ) : (
                      "–"
                    )}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(it.pricePerDozen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <p className="text-sm">
            <strong>{qtyLabel(t.units)}</strong> · <strong>{formatMoney(t.cost)}</strong>
            {po.status === "recibido" && po.receivedAt && (
              <span className="text-stone-500">
                {" "}
                · recibido {formatDateTime(po.receivedAt)}
                {po.receivedBy && names[po.receivedBy] ? ` por ${names[po.receivedBy]}` : ""}
              </span>
            )}
          </p>
          {pending && (
            <button type="submit" className={`${btn} ml-auto bg-emerald-700 text-white`}>
              Marcar recibido y sumar al stock
            </button>
          )}
        </div>
      </form>

      <div className="mt-2 flex flex-wrap justify-end gap-2">
          {pending && (
            <form action={setPurchaseOrderCancelled}>
              <input type="hidden" name="id" value={po.id} />
              <input type="hidden" name="cancel" value="1" />
              <button type="submit" className={`${btn} text-rose-700 hover:bg-rose-50`}>
                Cancelar pedido
              </button>
            </form>
          )}
          {po.status === "recibido" && (
            <form action={undoPurchaseReception}>
              <input type="hidden" name="id" value={po.id} />
              <button type="submit" className={`${btn} bg-stone-100`}>
                Deshacer recepción
              </button>
            </form>
          )}
          {po.status === "cancelado" && (
            <form action={setPurchaseOrderCancelled}>
              <input type="hidden" name="id" value={po.id} />
              <input type="hidden" name="cancel" value="0" />
              <button type="submit" className={`${btn} bg-stone-100`}>
                Reactivar
              </button>
            </form>
          )}
      </div>
    </article>
  );
}
