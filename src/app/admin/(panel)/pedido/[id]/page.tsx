import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { orders } from "@/lib/db/schema";
import { formatDateTime, orderCode } from "@/lib/format";
import { STATUS_META } from "@/lib/status";
import { EditOrderForm } from "./edit-form";

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) notFound();

  const order = await db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: { items: true, events: { with: { user: { columns: { name: true } } }, orderBy: (e, { desc }) => [desc(e.createdAt)] } },
  });
  if (!order) notFound();

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-2xl font-extrabold">Editar pedido {orderCode(order.id)}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_META[order.status].tone}`}>{STATUS_META[order.status].label}</span>
        </div>
        {order.status === "entregado" ? (
          <p className="mt-4 text-stone-700">
            Este pedido ya fue entregado. Para editarlo, primero deshacé la entrega desde{" "}
            <Link href={`/admin#pedido-${order.id}`} className="underline">
              la lista
            </Link>
            .
          </p>
        ) : (
          <EditOrderForm
            order={{
              id: order.id,
              updatedAt: order.updatedAt.toISOString(),
              customerName: order.customerName,
              phone: order.phone,
              pickupPoint: order.pickupPoint,
              fulfillment: order.fulfillment,
              address: order.address,
              notes: order.notes,
              paymentMethod: order.paymentMethod,
              deliveryFee: order.deliveryFee,
              depositWaived: order.depositDue === 0 && order.status !== "esperando_sena",
              depositPaid: order.depositPaid,
              items: Object.fromEntries(order.items.map((it) => [it.variety, it.quantity])),
            }}
          />
        )}
      </section>

      <aside className="rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="font-display text-xl font-extrabold">Historial</h2>
        <ol className="mt-3 grid gap-3 text-sm">
          {order.events.map((e) => (
            <li key={e.id} className="border-l-2 border-stone-200 pl-3">
              <p className="text-stone-500">
                {formatDateTime(e.createdAt)} · {e.user?.name ?? "Cliente"}
              </p>
              <p>{e.note ?? STATUS_META[e.toStatus].label}</p>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
