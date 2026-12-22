import Link from "next/link";
import { PICKUP_POINTS } from "@/lib/config";
import { requireAdmin } from "@/lib/auth";
import { saleSettings } from "@/lib/env";
import { formatMoney } from "@/lib/format";
import { incomingItems } from "@/lib/purchase";
import { getAllOrders, getPurchaseOrders, getStockMovements, publicOrigin } from "@/lib/queries";
import { computeStock, shortages, STOCK_PENDING } from "@/lib/stock";
import { unitsLabel } from "@/lib/pricing";
import { ORDER_STATUSES, STATUS_META, type OrderStatus } from "@/lib/status";
import { summarize } from "@/lib/summary";
import { markConfirmedAsReady } from "../actions";
import { OrderCard } from "./order-card";
import { StockOffer } from "./stock-offer";

type Search = { estado?: string; punto?: string; q?: string };

export default async function AdminHome({ searchParams }: { searchParams: Promise<Search> }) {
  // Se valida también acá: el layout no se vuelve a ejecutar en todas las navegaciones.
  await requireAdmin();
  const sp = await searchParams;
  const [all, origin, movements, pos] = await Promise.all([getAllOrders(), publicOrigin(), getStockMovements(), getPurchaseOrders()]);
  const stock = computeStock(movements, all, incomingItems(pos));
  const { deliveryDayLabel } = saleSettings();

  const estado = ORDER_STATUSES.includes(sp.estado as OrderStatus) ? (sp.estado as OrderStatus) : undefined;
  // La tabla por variedad sigue el filtro de estado; caja y contadores siempre son generales.
  const s = summarize(all, estado ? { statuses: [estado] } : {});
  const punto = PICKUP_POINTS.some((p) => p.id === sp.punto) ? sp.punto : undefined;
  const q = sp.q?.trim().toLowerCase() ?? "";
  const qDigits = q.replace(/\D/g, "");
  const list = all.filter(
    (o) =>
      (!estado || o.status === estado) &&
      (!punto || o.pickupPoint === punto) &&
      (!q ||
        o.customerName.toLowerCase().includes(q) ||
        (qDigits.length >= 3 && o.phone.includes(qDigits)) ||
        String(o.id) === q.replace("#", "")),
  );

  const href = (patch: Search) => {
    const next = new URLSearchParams(
      Object.entries({ estado, punto, q: sp.q, ...patch }).filter(([, v]) => v) as [string, string][],
    );
    return `/admin${next.size ? `?${next}` : ""}`;
  };

  return (
    <div className="grid gap-6">
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Vendido (activos)" value={formatMoney(s.money.sold)} />
        <Stat label="Señas cobradas" value={formatMoney(s.money.depositsCollected)} />
        <Stat label="Saldo a cobrar" value={formatMoney(s.money.balanceToCollect)} />
      </section>

      {stock.enabled && <StockOffer rows={stock.rows} compact />}

      <section className="overflow-x-auto rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="font-display text-xl font-extrabold">
          Por variedad{estado && <span className="text-stone-500"> · {STATUS_META[estado].label}</span>}
        </h2>
        <p className="text-sm text-stone-600">
          {estado
            ? `Solo pedidos en estado «${STATUS_META[estado].label}». Elegí «Todos» para ver el total activo.`
            : "Activos = todo lo no cancelado. Confirmadas = con seña recibida."}
        </p>
        <table className="mt-3 w-full min-w-[520px] text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="py-2 font-semibold">Variedad</th>
              {PICKUP_POINTS.map((p) => (
                <th key={p.id} className="py-2 text-right font-semibold">
                  {p.name}
                </th>
              ))}
              <th className="py-2 text-right font-semibold">{estado ? "Total" : "Activos"}</th>
              {!estado && <th className="py-2 text-right font-semibold">Confirmadas</th>}
              {stock.enabled && <th className="py-2 text-right font-semibold">Stock disp.</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {s.varieties.map((v) => (
              <tr key={v.id}>
                <td className="py-2 font-medium">{v.name}</td>
                {PICKUP_POINTS.map((p) => (
                  <td key={p.id} className="py-2 text-right tabular-nums">
                    {v.byPoint[p.id] || "–"}
                  </td>
                ))}
                <td className="py-2 text-right font-semibold tabular-nums">{v.active || "–"}</td>
                {!estado && <td className="py-2 text-right tabular-nums">{v.confirmed || "–"}</td>}
                {stock.enabled && (
                  <td className={`py-2 text-right font-semibold tabular-nums ${stock.byVariety[v.id].available < 0 ? "text-rose-700" : stock.byVariety[v.id].available === 0 ? "text-stone-400" : "text-emerald-800"}`}>
                    {stock.byVariety[v.id].available}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-stone-200 font-bold">
            <tr>
              <td className="py-2">Total</td>
              {PICKUP_POINTS.map((p) => (
                <td key={p.id} className="py-2 text-right tabular-nums">
                  {s.totals.byPoint[p.id]}
                </td>
              ))}
              <td className="py-2 text-right tabular-nums">
                {s.totals.active}
                <span className="block text-xs font-normal text-stone-500">{s.totals.active % 6 === 0 && s.totals.active > 0 ? unitsLabel(s.totals.active) : ""}</span>
              </td>
              {!estado && <td className="py-2 text-right tabular-nums">{s.totals.confirmed}</td>}
              {stock.enabled && <td className="py-2 text-right tabular-nums">{stock.rows.reduce((a, r) => a + r.available, 0)}</td>}
            </tr>
          </tfoot>
        </table>
      </section>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterLink href={href({ estado: undefined })} active={!estado}>
            Todos ({all.length})
          </FilterLink>
          {ORDER_STATUSES.map((st) => (
            <FilterLink key={st} href={href({ estado: st })} active={estado === st}>
              {STATUS_META[st].label} ({s.byStatus[st]})
            </FilterLink>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FilterLink href={href({ punto: undefined })} active={!punto}>
            Ambos puntos
          </FilterLink>
          {PICKUP_POINTS.map((p) => (
            <FilterLink key={p.id} href={href({ punto: p.id })} active={punto === p.id}>
              {p.name}
            </FilterLink>
          ))}
          <form action="/admin" className="ml-auto flex gap-2">
            {estado && <input type="hidden" name="estado" value={estado} />}
            {punto && <input type="hidden" name="punto" value={punto} />}
            <input
              name="q"
              defaultValue={sp.q}
              placeholder="Buscar nombre, teléfono o #"
              aria-label="Buscar pedido"
              className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </form>
        </div>
      </section>

      {/* Sin búsqueda activa: así lo que se ve coincide con lo que se marca. */}
      {estado === "confirmado" && !q && list.length > 0 && (
        <form action={markConfirmedAsReady} className="flex flex-wrap items-center gap-3 rounded-2xl bg-violet-50 p-4">
          {punto && <input type="hidden" name="punto" value={punto} />}
          <p className="text-sm text-violet-950">
            ¿Llegó el pedido del proveedor? Pasá {list.length === 1 ? "este pedido" : `estos ${list.length} pedidos`}
            {punto ? ` de ${PICKUP_POINTS.find((p) => p.id === punto)?.name}` : ""} a «Listo para entregar» de una vez.
          </p>
          <button type="submit" className="ml-auto min-h-10 rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white">
            Marcar {list.length === 1 ? "como listo" : `los ${list.length} como listos`}
          </button>
        </form>
      )}

      <section className="grid gap-3 lg:grid-cols-2">
        {list.length === 0 && <p className="text-stone-600">No hay pedidos con estos filtros.</p>}
        {list.map((o) => (
          <OrderCard
            key={o.id}
            order={o}
            origin={origin}
            deliveryDay={deliveryDayLabel}
            stockShortage={stock.enabled && STOCK_PENDING.includes(o.status) ? shortages(o, stock.byVariety) : []}
          />
        ))}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-sm text-stone-500">{label}</p>
      <p className="font-display text-3xl font-extrabold">{value}</p>
    </div>
  );
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full px-3 py-1.5 text-sm font-semibold ${active ? "bg-brasa text-crema" : "bg-white text-brasa shadow-sm"}`}
    >
      {children}
    </Link>
  );
}
