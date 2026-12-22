import { requireAdmin } from "@/lib/auth";
import { varietyName } from "@/lib/config";
import { formatDateTime } from "@/lib/format";
import Link from "next/link";
import { incomingItems } from "@/lib/purchase";
import { getAllOrders, getPurchaseOrders, getStockMovements } from "@/lib/queries";
import { computeStock } from "@/lib/stock";
import { StockOffer } from "../stock-offer";
import { StockForm } from "./stock-form";

const num = (n: number) => (n === 0 ? "–" : String(n));
const tone = (n: number) => (n < 0 ? "text-rose-700" : n === 0 ? "text-stone-400" : "text-emerald-800");

export default async function StockPage() {
  await requireAdmin();
  const [movements, orders, pos] = await Promise.all([getStockMovements(), getAllOrders(), getPurchaseOrders()]);
  const stock = computeStock(movements, orders, incomingItems(pos));
  const missing = stock.rows.filter((r) => r.available < 0);

  return (
    <div className="grid gap-6">
      <StockOffer rows={stock.rows} />

      <section className="overflow-x-auto rounded-2xl bg-white p-5 shadow-sm">
        <h1 className="font-display text-2xl font-extrabold">Stock por variedad</h1>
        <p className="text-sm text-stone-600">
          En unidades. Se descuenta al confirmar un pedido; si se cancela, edita o vuelve a «Esperando seña», se corrige solo.
        </p>
        {missing.length > 0 && (
          <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
            Hay pedidos confirmados sin stock suficiente:{" "}
            <strong>{missing.map((r) => `${r.name} (faltan ${-r.available})`).join(", ")}</strong>. Encargá más o registrá la compra.
          </p>
        )}
        <table className="mt-4 w-full min-w-[820px] text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="py-2 font-semibold">Variedad</th>
              <th className="py-2 text-right font-semibold">Cargado</th>
              <th className="py-2 text-right font-semibold">Confirmado</th>
              <th className="py-2 text-right font-semibold">Disponible</th>
              <th className="py-2 text-right font-semibold">Sin confirmar</th>
              <th className="py-2 text-right font-semibold">Si se confirman</th>
              <th className="py-2 text-right font-semibold">Encargado</th>
              <th className="py-2 text-right font-semibold">Con lo encargado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {stock.rows.map((r) => (
              <tr key={r.id}>
                <td className="py-2 font-medium">{r.name}</td>
                <td className="py-2 text-right tabular-nums">{num(r.loaded)}</td>
                <td className="py-2 text-right tabular-nums">{num(r.committed)}</td>
                <td className={`py-2 text-right text-base font-bold tabular-nums ${tone(r.available)}`}>{r.available}</td>
                <td className="py-2 text-right tabular-nums">{num(r.pending)}</td>
                <td className={`py-2 text-right tabular-nums ${tone(r.afterPending)}`}>{r.afterPending}</td>
                <td className="py-2 text-right tabular-nums">{num(r.ordered)}</td>
                <td
                  className={`py-2 text-right font-semibold tabular-nums ${r.afterPending <= 0 && r.withOrdered > 0 ? "rounded-lg bg-violet-50 text-violet-800" : tone(r.withOrdered)}`}
                >
                  {r.withOrdered}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-stone-500">
          «Sin confirmar» son pedidos esperando seña o cotización: todavía no descuentan. «Si se confirman» muestra cómo quedaría el stock.
          «Encargado» es lo pedido al proveedor que todavía no llegó; se suma al stock al marcarlo como recibido en{" "}
          <Link href="/admin/proveedor" className="underline">
            Proveedor
          </Link>
          .
        </p>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="font-display text-xl font-extrabold">Cargar stock</h2>
        <div className="mt-3">
          <StockForm />
        </div>
      </section>

      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="font-display text-xl font-extrabold">Movimientos</h2>
        {movements.length === 0 ? (
          <p className="mt-2 text-sm text-stone-600">Todavía no cargaste stock. Empezá con lo que tenés hoy disponible.</p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100 text-sm">
            {movements.slice(0, 50).map((m) => (
              <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <span>
                  <span className={`font-bold tabular-nums ${m.quantity < 0 ? "text-rose-700" : "text-emerald-800"}`}>
                    {m.quantity > 0 ? "+" : ""}
                    {m.quantity}
                  </span>{" "}
                  {varietyName(m.variety)} · {m.kind === "compra" ? "Compra" : "Ajuste"}
                  {m.note && <span className="text-stone-500"> — {m.note}</span>}
                </span>
                <span className="text-stone-500">
                  {formatDateTime(m.createdAt)} · {m.user?.name ?? "—"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
