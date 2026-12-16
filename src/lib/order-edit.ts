import { pointName, PRICING, varietyName } from "./config";
import type { OrderWithItems } from "./db/schema";
import type { OrderInput } from "./order-input";
import type { Cart, Quote } from "./pricing";
import type { OrderStatus } from "./status";

export type OrderUpdatePlan = {
  patch: {
    customerName: string;
    phone: string;
    pickupPoint: string;
    fulfillment: OrderInput["fulfillment"];
    address: string | null;
    notes: string | null;
    paymentMethod: OrderInput["paymentMethod"];
    totalUnits: number;
    subtotal: number;
    deliveryFee: number | null;
    depositDue: number;
  };
  status: OrderStatus;
  items: { variety: string; quantity: number }[];
  /** Resumen legible para el historial ("Carne 12→18; Envío $2000→$2500"). Vacío si no cambió nada. */
  changes: string[];
};

const money = (n: number | null) => (n === null ? "sin cotizar" : `$${n}`);

/**
 * Calcula cómo queda un pedido editado. Pura: sin base de datos, testeable.
 * - Recalcula subtotal y seña. Un pedido confirmado sin seña (seña exigida 0) la mantiene en 0.
 * - Ajusta el estado solo cuando la modalidad lo obliga: delivery sin costo vuelve a "a cotizar";
 *   un retiro no necesita cotización y pasa a "esperando seña". Confirmados se respetan.
 */
export function planOrderUpdate(current: OrderWithItems, input: OrderInput, cart: Cart, q: Quote, feeInput: number | null): OrderUpdatePlan {
  const isDelivery = input.fulfillment === "delivery";
  const deliveryFee = isDelivery ? feeInput : null;
  const depositWaived = current.depositDue === 0 && current.status !== "esperando_sena";
  const depositDue = depositWaived ? 0 : Math.ceil(q.subtotal * PRICING.depositRate);

  let status = current.status;
  if (status === "esperando_sena" && isDelivery && deliveryFee === null) status = "a_cotizar";
  if (status === "a_cotizar" && (!isDelivery || deliveryFee !== null)) status = "esperando_sena";

  const items = Object.entries(cart).map(([variety, quantity]) => ({ variety, quantity: quantity! }));

  const changes: string[] = [];
  const before = new Map(current.items.map((it) => [it.variety, it.quantity]));
  const after = new Map(items.map((it) => [it.variety, it.quantity]));
  for (const v of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(v) ?? 0;
    const b = after.get(v) ?? 0;
    if (a !== b) changes.push(`${varietyName(v)} ${a}→${b}`);
  }
  const cmp = (label: string, a: string | null, b: string | null) => {
    if ((a ?? "") !== (b ?? "")) changes.push(`${label}: ${a || "—"} → ${b || "—"}`);
  };
  cmp("Nombre", current.customerName, input.name);
  cmp("Teléfono", current.phone, input.phone);
  cmp("Punto", pointName(current.pickupPoint), pointName(input.pickupPoint));
  cmp("Modalidad", current.fulfillment, input.fulfillment);
  cmp("Dirección", current.address, isDelivery ? (input.address ?? null) : null);
  cmp("Pago", current.paymentMethod, input.paymentMethod);
  cmp("Notas", current.notes, input.notes ?? null);
  if ((current.fulfillment === "delivery" ? current.deliveryFee : null) !== deliveryFee) {
    changes.push(`Envío ${money(current.deliveryFee)} → ${money(deliveryFee)}`);
  }

  return {
    patch: {
      customerName: input.name,
      phone: input.phone,
      pickupPoint: input.pickupPoint,
      fulfillment: input.fulfillment,
      address: isDelivery ? (input.address ?? null) : null,
      notes: input.notes ?? null,
      paymentMethod: input.paymentMethod,
      totalUnits: q.units,
      subtotal: q.subtotal,
      deliveryFee,
      depositDue,
    },
    status,
    items,
    changes,
  };
}
