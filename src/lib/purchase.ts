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

/**
 * El proveedor trabaja por docena o media docena: convierte docenas (1, 1.5, "2,5"…) a unidades.
 * Devuelve null si no es un número ≥ 0 múltiplo de media docena.
 */
export function dozensToUnits(raw: unknown): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === "") return 0;
  const n = Number(String(raw).replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 1000) return null;
  const halves = n * 2;
  if (Math.abs(halves - Math.round(halves)) > 1e-9) return null;
  return Math.round(halves) * 6;
}

/** 18 → "1½", 24 → "2", 6 → "½" (para mostrar docenas compactas). */
export function dozensShort(units: number): string {
  const whole = Math.floor(units / 12);
  const half = units % 12 === 6;
  if (units % 6 !== 0) return `${units} u.`;
  return half ? (whole === 0 ? "½" : `${whole}½`) : String(whole);
}
