"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { orderEvents, orders } from "@/lib/db/schema";
import { canTransition, ORDER_STATUSES, type OrderStatus } from "@/lib/status";

const id = z.coerce.number().int().positive();
const amount = z.coerce.number().int().min(0).max(10_000_000);

/**
 * Aplica un cambio de estado de forma atómica. El WHERE incluye el estado actual
 * (bloqueo optimista): si dos personas tocan el mismo pedido a la vez, gana una sola.
 */
async function transition(
  orderId: number,
  to: OrderStatus,
  patch: Partial<typeof orders.$inferInsert> = {},
  note?: string,
) {
  await db.transaction(async (tx) => {
    const current = await tx.query.orders.findFirst({ where: eq(orders.id, orderId), columns: { status: true } });
    if (!current) throw new Error("Pedido inexistente");

    const sameStatus = current.status === to;
    if (!sameStatus && !canTransition(current.status, to)) {
      throw new Error(`Transición inválida: ${current.status} → ${to}`);
    }

    const updated = await tx
      .update(orders)
      .set({ ...patch, status: to, updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, current.status)))
      .returning({ id: orders.id });
    if (updated.length === 0) throw new Error("El pedido cambió mientras lo editabas; recargá la página.");

    if (!sameStatus || note) {
      await tx.insert(orderEvents).values({ orderId, fromStatus: current.status, toStatus: to, note });
    }
  });
  revalidatePath("/admin", "layout");
}

/** Guarda el costo del envío. Si estaba "a cotizar", pasa a "esperando seña". */
export async function setDeliveryFee(formData: FormData) {
  await requireAdmin();
  const data = z.object({ id, fee: amount }).parse(Object.fromEntries(formData));
  const order = await db.query.orders.findFirst({ where: eq(orders.id, data.id), columns: { status: true } });
  if (!order) return;
  const to: OrderStatus = order.status === "a_cotizar" ? "esperando_sena" : order.status;
  await transition(data.id, to, { deliveryFee: data.fee }, `Envío cotizado en $${data.fee}`);
}

/** Registra la seña recibida y confirma el pedido. */
export async function registerDeposit(formData: FormData) {
  await requireAdmin();
  const data = z.object({ id, paid: amount }).parse(Object.fromEntries(formData));
  await transition(data.id, "confirmado", { depositPaid: data.paid }, `Seña recibida: $${data.paid}`);
}

/** Cambios de estado sin datos extra: entregar, cancelar, reactivar, volver atrás. */
export async function changeStatus(formData: FormData) {
  await requireAdmin();
  const data = z.object({ id, to: z.enum(ORDER_STATUSES) }).parse(Object.fromEntries(formData));
  await transition(data.id, data.to);
}
