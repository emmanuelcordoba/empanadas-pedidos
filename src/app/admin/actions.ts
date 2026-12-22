"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireUser } from "@/lib/auth";
import { PICKUP_POINT_IDS, PRICING } from "@/lib/config";
import { db } from "@/lib/db";
import { orderEvents, orders } from "@/lib/db/schema";
import { canTransition, ORDER_STATUSES, type OrderStatus } from "@/lib/status";

const id = z.coerce.number().int().positive();
const amount = z.coerce.number().int().min(0).max(10_000_000);

/**
 * Aplica un cambio de estado de forma atómica y registra quién lo hizo.
 * El WHERE incluye el estado actual (bloqueo optimista): si dos personas tocan el
 * mismo pedido a la vez, gana una sola.
 */
async function transition(
  userId: number,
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
      await tx.insert(orderEvents).values({ orderId, fromStatus: current.status, toStatus: to, note, userId });
    }
  });
  revalidatePath("/admin", "layout");
}

/** Guarda el costo del envío. Si estaba "a cotizar", pasa a "esperando seña". */
export async function setDeliveryFee(formData: FormData) {
  const user = await requireAdmin();
  const data = z.object({ id, fee: amount }).parse(Object.fromEntries(formData));
  const order = await db.query.orders.findFirst({ where: eq(orders.id, data.id), columns: { status: true } });
  if (!order) return;
  const to: OrderStatus = order.status === "a_cotizar" ? "esperando_sena" : order.status;
  await transition(user.id, data.id, to, { deliveryFee: data.fee }, `Envío cotizado en $${data.fee}`);
}

/** Registra la seña recibida y confirma el pedido. */
export async function registerDeposit(formData: FormData) {
  const user = await requireAdmin();
  const data = z.object({ id, paid: amount }).parse(Object.fromEntries(formData));
  // stockCounted: desde esta confirmación sus unidades se descuentan del stock.
  await transition(user.id, data.id, "confirmado", { depositPaid: data.paid, stockCounted: true }, `Seña recibida: $${data.paid}`);
}

/** Confirma sin pedir seña (pedidos de confianza): seña exigida y pagada quedan en $0. */
export async function confirmWithoutDeposit(formData: FormData) {
  const user = await requireAdmin();
  const data = z.object({ id }).parse(Object.fromEntries(formData));
  await transition(user.id, data.id, "confirmado", { depositDue: 0, depositPaid: 0, stockCounted: true }, "Confirmado sin seña");
}

/** Cambios de estado sin datos extra: entregar, cancelar, reactivar, volver atrás. Solo admin. */
export async function changeStatus(formData: FormData) {
  const user = await requireAdmin();
  const data = z.object({ id, to: z.enum(ORDER_STATUSES) }).parse(Object.fromEntries(formData));

  // Si vuelve a "esperando seña" un pedido que se había confirmado sin seña, se restaura el 50%.
  let patch: Partial<typeof orders.$inferInsert> = {};
  if (data.to === "esperando_sena") {
    const o = await db.query.orders.findFirst({ where: eq(orders.id, data.id), columns: { subtotal: true, depositDue: true } });
    if (o && o.depositDue === 0) patch = { depositDue: Math.ceil(o.subtotal * PRICING.depositRate) };
  }
  await transition(user.id, data.id, data.to, patch);
}

/**
 * Entregar / deshacer entrega desde la hoja de ruta. Lo puede hacer un admin
 * o el cadete del punto al que pertenece el pedido (se valida contra la base, no contra el form).
 */
export async function toggleDelivered(formData: FormData) {
  const user = await requireUser();
  const data = z.object({ id, delivered: z.enum(["1", "0"]) }).parse(Object.fromEntries(formData));
  const order = await db.query.orders.findFirst({
    where: eq(orders.id, data.id),
    columns: { pickupPoint: true },
  });
  if (!order) return;
  if (user.role !== "admin" && user.pickupPoint !== order.pickupPoint) throw new Error("Sin permiso para este pedido");
  // Deshacer una entrega vuelve a "listo": el pedido ya estaba físicamente disponible.
  await transition(user.id, data.id, data.delivered === "1" ? "entregado" : "listo");
}

/**
 * Cuando llega el pedido del proveedor: pasa a "listo" todos los confirmados
 * (opcionalmente de un punto) en una sola operación, con un evento por pedido.
 */
export async function markConfirmedAsReady(formData: FormData) {
  const user = await requireAdmin();
  const { punto } = z.object({ punto: z.enum(PICKUP_POINT_IDS).optional() }).parse({ punto: formData.get("punto") || undefined });

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(orders)
      .set({ status: "listo", updatedAt: new Date() })
      .where(and(eq(orders.status, "confirmado"), punto ? eq(orders.pickupPoint, punto) : undefined))
      .returning({ id: orders.id });
    if (updated.length > 0) {
      await tx.insert(orderEvents).values(
        updated.map((o) => ({ orderId: o.id, fromStatus: "confirmado" as const, toStatus: "listo" as const, note: "Marcado listo (en lote)", userId: user.id })),
      );
    }
  });
  revalidatePath("/admin", "layout");
}
