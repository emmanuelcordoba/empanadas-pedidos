import type { Order } from "./db/schema";

/** Totales derivados del pedido. Puro: se usa en servidor y en tests. */
export function orderTotals(o: Pick<Order, "subtotal" | "deliveryFee" | "depositPaid" | "depositDue" | "fulfillment">) {
  const fee = o.fulfillment === "delivery" ? (o.deliveryFee ?? null) : 0;
  const total = o.subtotal + (fee ?? 0);
  return {
    fee,
    feePending: fee === null,
    total,
    depositPending: Math.max(0, o.depositDue - o.depositPaid),
    /** Lo que el cadete tiene que cobrar al entregar. */
    balance: Math.max(0, total - o.depositPaid),
  };
}
