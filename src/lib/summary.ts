import { PICKUP_POINTS, VARIETIES } from "./config";
import type { OrderWithItems } from "./db/schema";
import { orderTotals } from "./orders";
import { ACTIVE_STATUSES, ORDER_STATUSES, type OrderStatus } from "./status";

const CONFIRMED: readonly OrderStatus[] = ["confirmado", "listo", "entregado"];

export type VarietyRow = {
  id: string;
  name: string;
  /** Unidades por punto, de los estados contados (por defecto, los activos). */
  byPoint: Record<string, number>;
  /** Unidades totales de los estados contados. */
  active: number;
  confirmed: number;
};

/**
 * Resumen para compras/producción y caja. Puro, testeable, O(pedidos × ítems).
 * `statuses` define qué pedidos suman en la tabla por variedad (p. ej. el filtro de estado del panel);
 * la caja y los contadores por estado siempre se calculan sobre todos los pedidos.
 */
export function summarize(list: OrderWithItems[], opts: { statuses?: readonly OrderStatus[] } = {}) {
  const counted = opts.statuses ?? ACTIVE_STATUSES;
  const rows = new Map<string, VarietyRow>(
    VARIETIES.map((v) => [
      v.id,
      { id: v.id, name: v.name, byPoint: Object.fromEntries(PICKUP_POINTS.map((p) => [p.id, 0])), active: 0, confirmed: 0 },
    ]),
  );
  const byStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Record<OrderStatus, number>;
  let sold = 0;
  let depositsCollected = 0;
  let balanceToCollect = 0;

  for (const o of list) {
    byStatus[o.status] += 1;

    if (ACTIVE_STATUSES.includes(o.status)) {
      const t = orderTotals(o);
      sold += t.total;
      depositsCollected += o.depositPaid;
      if (o.status !== "entregado") balanceToCollect += t.balance;
    }

    if (!counted.includes(o.status)) continue;
    for (const it of o.items) {
      const row = rows.get(it.variety);
      if (!row) continue; // variedad dada de baja del catálogo
      row.active += it.quantity;
      row.byPoint[o.pickupPoint] = (row.byPoint[o.pickupPoint] ?? 0) + it.quantity;
      if (CONFIRMED.includes(o.status)) row.confirmed += it.quantity;
    }
  }

  const varieties = [...rows.values()];
  return {
    varieties,
    totals: {
      active: varieties.reduce((a, r) => a + r.active, 0),
      confirmed: varieties.reduce((a, r) => a + r.confirmed, 0),
      byPoint: Object.fromEntries(PICKUP_POINTS.map((p) => [p.id, varieties.reduce((a, r) => a + (r.byPoint[p.id] ?? 0), 0)])),
    },
    byStatus,
    money: { sold, depositsCollected, balanceToCollect },
  };
}
