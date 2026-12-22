import type { PurchaseOrderWithItems } from "./db/schema";

/** Totales de un pedido al proveedor. El costo se calcula por docena (medias docenas incluidas). */
export function purchaseTotals(po: Pick<PurchaseOrderWithItems, "items" | "status">) {
  const received = po.status === "recibido";
  let units = 0;
  let cost = 0;
  for (const it of po.items) {
    const q = received ? (it.receivedQuantity ?? it.quantity) : it.quantity;
    units += q;
    cost += Math.round((q * it.pricePerDozen) / 12);
  }
  return { units, cost };
}

/** Ítems pendientes de recibir de todos los pedidos al proveedor (para el stock "encargado"). */
export function incomingItems(pos: PurchaseOrderWithItems[]) {
  return pos.filter((po) => po.status === "pendiente").flatMap((po) => po.items.map((it) => ({ variety: it.variety, quantity: it.quantity })));
}
