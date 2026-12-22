import Link from "next/link";
import { unitsLabel } from "@/lib/pricing";
import { offerStatus, type OfferStatus, type StockRow } from "@/lib/stock";

const META: Record<OfferStatus, { label: string; card: string; dot: string }> = {
  ahora: { label: "Disponible ahora", card: "border-emerald-300 bg-emerald-50 text-emerald-950", dot: "bg-emerald-600" },
  al_llegar: { label: "Al llegar el proveedor", card: "border-violet-300 bg-violet-50 text-violet-950", dot: "bg-violet-600" },
  sin_stock: { label: "Sin stock", card: "border-rose-200 bg-rose-50 text-rose-950", dot: "bg-rose-500" },
};

const qty = (n: number) => (n % 6 === 0 ? `${unitsLabel(n)} (${n} u.)` : `${n} u.`);

/** Semáforo de lo que se puede ofrecer por variedad (stock actual vs. lo que llega del proveedor). */
export function StockOffer({ rows, compact = false }: { rows: StockRow[]; compact?: boolean }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold">Para ofrecer</h2>
        <div className="flex flex-wrap gap-3 text-xs text-stone-600">
          {(Object.keys(META) as OfferStatus[]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={`size-2.5 rounded-full ${META[k].dot}`} aria-hidden="true"></span>
              {META[k].label}
            </span>
          ))}
          {compact && (
            <Link href="/admin/stock" className="underline">
              Ver stock
            </Link>
          )}
        </div>
      </div>
      <p className="text-sm text-stone-600">Ya descontados los pedidos confirmados y los que esperan seña.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {rows.map((r) => {
          const o = offerStatus(r);
          const m = META[o.status];
          return (
            <li key={r.id} className={`rounded-xl border-2 p-3 ${m.card}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{r.name}</span>
                <span className={`size-3 shrink-0 rounded-full ${m.dot}`} aria-hidden="true"></span>
              </div>
              <p className="mt-1 text-xs font-bold tracking-wide uppercase opacity-80">{m.label}</p>
              <p className="mt-1 text-sm">
                {o.status === "ahora" && (
                  <>
                    <strong>{qty(o.now)}</strong>
                    {o.incoming > 0 && <span className="opacity-80"> · +{qty(o.incoming)} al llegar</span>}
                  </>
                )}
                {o.status === "al_llegar" && (
                  <>
                    <strong>{qty(o.incoming)}</strong> cuando llegue lo encargado
                  </>
                )}
                {o.status === "sin_stock" && (r.withOrdered < 0 ? <>Faltan {qty(-r.withOrdered)} para cubrir pedidos</> : <>Nada para ofrecer</>)}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
