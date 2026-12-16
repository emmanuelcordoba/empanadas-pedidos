import { z } from "zod";
import { FULFILLMENTS, PAYMENT_METHODS, PICKUP_POINT_IDS, VARIETY_IDS } from "./config";
import { normalizeArPhone } from "./phone";
import { quote, sanitizeCart, type Cart, type Quote } from "./pricing";

/**
 * Validación de un pedido, compartida por el formulario público y la edición del panel:
 * una sola fuente de reglas (datos del cliente, entrega y cantidades).
 */
export type OrderField = "name" | "phone" | "pickupPoint" | "fulfillment" | "address" | "paymentMethod" | "items" | "deliveryFee" | "form";
export type OrderErrors = Partial<Record<OrderField, string>>;

const OrderSchema = z
  .object({
    name: z.string().trim().min(2, "Ingresá el nombre").max(80),
    phone: z.string().trim().transform((v, ctx) => {
      const normalized = normalizeArPhone(v);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: "Revisá el número: código de área + número, ej. 381 5551234" });
        return z.NEVER;
      }
      return normalized;
    }),
    pickupPoint: z.enum(PICKUP_POINT_IDS, { error: "Elegí un punto de entrega" }),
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

export type OrderInput = z.infer<typeof OrderSchema>;

export type ParsedOrder =
  | { ok: true; data: OrderInput; cart: Cart; quote: Quote }
  | { ok: false; errors: OrderErrors };

const field = (formData: FormData, key: string) => {
  const v = formData.get(key);
  return typeof v === "string" && v.trim() !== "" ? v : undefined;
};

export function parseOrderForm(formData: FormData): ParsedOrder {
  const parsed = OrderSchema.safeParse({
    name: formData.get("name") ?? "",
    phone: formData.get("phone") ?? "",
    pickupPoint: formData.get("pickupPoint"),
    fulfillment: formData.get("fulfillment"),
    address: field(formData, "address"),
    paymentMethod: formData.get("paymentMethod"),
    notes: field(formData, "notes"),
  });

  // El precio siempre se recalcula en el servidor a partir de las cantidades.
  const cart = sanitizeCart(Object.fromEntries(VARIETY_IDS.map((id) => [id, formData.get(`qty_${id}`)])));
  const q = quote(cart);

  const errors: OrderErrors = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as OrderField;
      errors[key] ??= issue.message;
    }
  }
  if (!q.isValid) {
    errors.items =
      q.units < 6
        ? "El pedido mínimo es media docena."
        : q.missingToStep > 0
          ? `Completá de a media docena: faltan ${q.missingToStep}.`
          : "Para pedidos tan grandes escribinos por WhatsApp.";
  }

  if (!parsed.success || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: parsed.data, cart, quote: q };
}
