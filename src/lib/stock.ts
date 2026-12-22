import { VARIETIES } from "./config";
import type { OrderWithItems, StockMovement } from "./db/schema";
import type { OrderStatus } from "./status";

/** Estados en los que un pedido "ocupa" stock (si se confirmó con el control de stock activo). */
export const STOCK_CONSUMING: readonly OrderStatus[] = ["confirmado", "listo", "entregado"];
/** Demanda que todavía no descuenta: pedidos que esperan cotización o seña. */
export const STOCK_PENDING: readonly OrderStatus[] = ["a_cotizar", "esperando_sena"];

export type StockRow = {
  id: string;
  name: string;
  /** Compras + ajustes cargados. */
  loaded: number;
  /** Unidades de pedidos confirmados que descuentan. */
  committed: number;
  /** loaded − committed. Puede ser negativo: indica cuánto falta encargar. */
  available: number;
  /** Unidades pedidas que aún no se confirmaron. */
  pending: number;
  /** Lo que quedaría si se confirman todos los pendientes. */
  afterPending: number;
  /** Unidades encargadas al proveedor que todavía no llegaron. */
  ordered: number;
  /** afterPending + ordered: cómo queda todo cuando llegue lo encargado. */
  withOrdered: number;
};

/**
 * Stock derivado (no se guarda): movimientos − pedidos que descuentan.
 * Como se recalcula desde el estado actual de los pedidos, cancelar, editar o volver
 * a "esperando seña" corrige el stock sin lógica extra. Pura y testeable.
 */
export function computeStock(
  movements: Pick<StockMovement, "variety" | "quantity">[],
  orders: OrderWithItems[],
  /** Ítems de pedidos al proveedor pendientes de recibir. */
  incoming: { variety: string; quantity: number }[] = [],
) {
  const rows = new Map<string, StockRow>(
    VARIETIES.map((v) => [
      v.id,
      { id: v.id, name: v.name, loaded: 0, committed: 0, available: 0, pending: 0, afterPending: 0, ordered: 0, withOrdered: 0 },
    ]),
  );
  for (const it of incoming) {
    const r = rows.get(it.variety);
    if (r) r.ordered += it.quantity;
  }

  for (const m of movements) {
    const r = rows.get(m.variety);
    if (r) r.loaded += m.quantity;
  }
  for (const o of orders) {
    const consumes = o.stockCounted && STOCK_CONSUMING.includes(o.status);
    const pending = STOCK_PENDING.includes(o.status);
    if (!consumes && !pending) continue;
    for (const it of o.items) {
      const r = rows.get(it.variety);
      if (!r) continue;
      if (consumes) r.committed += it.quantity;
      else r.pending += it.quantity;
    }
  }
  for (const r of rows.values()) {
    r.available = r.loaded - r.committed;
    r.afterPending = r.available - r.pending;
    r.withOrdered = r.afterPending + r.ordered;
  }

  const list = [...rows.values()];
  return {
    rows: list,
    byVariety: Object.fromEntries(list.map((r) => [r.id, r])) as Record<string, StockRow>,
    /** true si alguna vez se cargó stock: antes de eso no se muestran avisos. */
    enabled: movements.length > 0 || incoming.length > 0,
  };
}

/** Variedades de un pedido que no alcanzan con el disponible actual (para avisar antes de confirmar). */
export function shortages(order: Pick<OrderWithItems, "items">, byVariety: Record<string, StockRow>) {
  return order.items
    .map((it) => ({ variety: it.variety, name: byVariety[it.variety]?.name ?? it.variety, missing: it.quantity - (byVariety[it.variety]?.available ?? 0) }))
    .filter((s) => s.missing > 0);
}

/**
 * Sugerencia para el próximo pedido al proveedor: lo que falta para cubrir confirmados y pendientes,
 * descontando lo ya encargado, redondeado hacia arriba a medias docenas.
 */
export function suggestPurchase(rows: StockRow[]): Record<string, number> {
  return Object.fromEntries(
    rows.map((r) => {
      const missing = Math.max(0, -r.withOrdered);
      return [r.id, Math.ceil(missing / 6) * 6];
    }),
  );
}

export type OfferStatus = "ahora" | "al_llegar" | "sin_stock";

/**
 * Qué se puede ofrecer de cada variedad, ya descontados confirmados y pendientes:
 * - "ahora": alcanza con el stock actual.
 * - "al_llegar": solo alcanza sumando lo encargado al proveedor (todavía no es stock).
 * - "sin_stock": no alcanza ni con lo encargado.
 */
export function offerStatus(r: StockRow): { status: OfferStatus; now: number; incoming: number } {
  const now = Math.max(0, r.afterPending);
  const incoming = Math.max(0, r.withOrdered) - now;
  const status: OfferStatus = now > 0 ? "ahora" : r.withOrdered > 0 ? "al_llegar" : "sin_stock";
  return { status, now, incoming };
}
