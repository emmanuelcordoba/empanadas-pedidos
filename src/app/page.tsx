import { connection } from "next/server";
import { PICKUP_POINTS, PRICING, VARIETIES } from "@/lib/config";
import { ordersOpen, saleSettings } from "@/lib/env";
import { formatMoney } from "@/lib/format";
import { waLink } from "@/lib/phone";
import { OrderForm } from "./order-form";

export default async function Home() {
  await connection(); // el cierre de pedidos depende de la hora del request, no del build
  const s = saleSettings();
  const open = ordersOpen();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <header className="rounded-3xl bg-brasa px-6 py-10 text-crema sm:px-10">
        <p className="inline-block rounded-full bg-mostaza px-4 py-1.5 text-sm font-bold tracking-wider text-brasa">
          POR ENCARGO{s.deliveryDayLabel ? ` · ${s.deliveryDayLabel.toUpperCase()}` : ""}
        </p>
        <h1 className="mt-4 font-display text-5xl leading-none font-extrabold sm:text-7xl">Empanadas caseras</h1>
        <p className="mt-4 max-w-2xl text-lg text-crema/85">
          {VARIETIES.map((v) => v.name).join(" · ")}
        </p>
        <div className="mt-6 flex flex-wrap gap-3 text-sm sm:text-base">
          <span className="rounded-2xl border border-crema/25 px-4 py-2">
            Docena <strong>{formatMoney(PRICING.dozen)}</strong>
          </span>
          <span className="rounded-2xl bg-mostaza px-4 py-2 text-brasa">
            Desde 2 docenas <strong>{formatMoney(PRICING.promoDozen)}</strong> c/u
          </span>
          <span className="rounded-2xl border border-crema/25 px-4 py-2">
            Retiro: {PICKUP_POINTS.map((p) => p.name).join(" o ")}
          </span>
        </div>
        {s.cutoffLabel && open && <p className="mt-5 text-crema/80">Tomamos pedidos hasta el {s.cutoffLabel}.</p>}
      </header>

      <div className="mt-8">
        {open ? (
          <OrderForm />
        ) : (
          <section className="rounded-3xl bg-white p-8 text-center shadow-sm">
            <h2 className="font-display text-3xl font-extrabold">Los pedidos para esta tanda cerraron</h2>
            <p className="mt-2 text-stone-600">Escribinos y te avisamos de la próxima.</p>
            {s.whatsapp && (
              <a
                href={waLink(s.whatsapp, "¡Hola! Quiero enterarme de la próxima tanda de empanadas.")}
                className="mt-6 inline-block rounded-2xl bg-brasa px-6 py-3 font-bold text-crema"
              >
                Escribir por WhatsApp
              </a>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
