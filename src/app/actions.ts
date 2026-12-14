"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { FULFILLMENTS, PAYMENT_METHODS, PICKUP_POINT_IDS, VARIETY_IDS } from "@/lib/config";
import { db } from "@/lib/db";
import { orderEvents, orderItems, orders } from "@/lib/db/schema";
import { ordersOpen } from "@/lib/env";
import { normalizeArPhone } from "@/lib/phone";
import { quote, sanitizeCart } from "@/lib/pricing";
import { initialStatus } from "@/lib/status";

export type OrderFormState = {
  errors?: Partial<Record<"name" | "phone" | "pickupPoint" | "fulfillment" | "address" | "paymentMethod" | "items" | "form", string>>;
};

const OrderSchema = z
  .object({
    name: z.string().trim().min(2, "Ingresá tu nombre").max(80),
    phone: z.string().trim().transform((v, ctx) => {
      const normalized = normalizeArPhone(v);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: "Revisá el número: código de área + número, ej. 381 5551234" });
        return z.NEVER;
      }
      return normalized;
    }),
    pickupPoint: z.enum(PICKUP_POINT_IDS, { error: "Elegí un punto de retiro" }),
    fulfillment: z.enum(FULFILLMENTS, { error: "Elegí retiro o delivery" }),
    address: z.string().trim().max(200).optional(),
    paymentMethod: z.enum(PAYMENT_METHODS, { error: "Elegí cómo pagás" }),
    notes: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillment === "delivery" && (!data.address || data.address.length < 5)) {
      ctx.addIssue({ code: "custom", path: ["address"], message: "Necesitamos la dirección para cotizar el envío" });
    }
  });

export async function createOrder(_prev: OrderFormState, formData: FormData): Promise<OrderFormState> {
  // Honeypot: un bot completa todos los campos; una persona no ve este.
  if (formData.get("website")) return { errors: { form: "No pudimos procesar el pedido." } };

  if (!ordersOpen()) return { errors: { form: "Los pedidos para esta tanda ya cerraron." } };

  const parsed = OrderSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
    pickupPoint: formData.get("pickupPoint"),
    fulfillment: formData.get("fulfillment"),
    address: formData.get("address") || undefined,
    paymentMethod: formData.get("paymentMethod"),
    notes: formData.get("notes") || undefined,
  });

  // El precio se recalcula acá: lo que mande el navegador para el total se ignora.
  const cart = sanitizeCart(Object.fromEntries(VARIETY_IDS.map((id) => [id, formData.get(`qty_${id}`)])));
  const q = quote(cart);

  const errors: OrderFormState["errors"] = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof NonNullable<OrderFormState["errors"]>;
      errors[key] ??= issue.message;
    }
  }
  if (!q.isValid) {
    errors.items =
      q.units < 6
        ? "El pedido mínimo es media docena."
        : q.missingToStep > 0
          ? `Completá de a media docena: te faltan ${q.missingToStep}.`
          : "Para pedidos tan grandes escribinos por WhatsApp.";
  }
  if (!parsed.success || Object.keys(errors).length > 0) return { errors };

  const data = parsed.data;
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
