"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { orderEvents, orderItems, orders } from "@/lib/db/schema";
import { ordersOpen } from "@/lib/env";
import { parseOrderForm, type OrderErrors } from "@/lib/order-input";
import { initialStatus } from "@/lib/status";

export type OrderFormState = { errors?: OrderErrors };

export async function createOrder(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  // Honeypot: un bot completa todos los campos; una persona no ve este.
  if (formData.get("website")) return { errors: { form: "No pudimos procesar el pedido." } };

  if (!ordersOpen()) return { errors: { form: "Los pedidos para esta tanda ya cerraron." } };

  const parsed = parseOrderForm(formData);
  if (!parsed.ok) return { errors: parsed.errors };

  const { data, cart, quote: q } = parsed;
  const token = randomBytes(12).toString("base64url");
  const status = initialStatus(data.fulfillment);

  try {
    await db.transaction(async (tx) => {
      const [order] = await tx
        .insert(orders)
        .values({
          token,
          status,
          customerName: data.name,
          phone: data.phone,
          pickupPoint: data.pickupPoint,
          fulfillment: data.fulfillment,
          address: data.fulfillment === "delivery" ? data.address : null,
          notes: data.notes ?? null,
          paymentMethod: data.paymentMethod,
          totalUnits: q.units,
          subtotal: q.subtotal,
          depositDue: q.deposit,
        })
        .returning({ id: orders.id });

      await tx.insert(orderItems).values(
        Object.entries(cart).map(([variety, quantity]) => ({ orderId: order.id, variety, quantity: quantity! })),
      );
      await tx.insert(orderEvents).values({ orderId: order.id, toStatus: status, note: "Pedido creado por el cliente" });
    });
  } catch (err) {
    console.error("createOrder failed", err);
    return { errors: { form: "Hubo un problema guardando el pedido. Probá de nuevo en un momento." } };
  }

  // redirect() lanza una excepción controlada: va fuera del try.
  redirect(`/pedido/${token}?nuevo=1`);
}
