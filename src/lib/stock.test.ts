import { describe, expect, it } from "vitest";
import type { OrderWithItems } from "./db/schema";
import { computeStock, shortages } from "./stock";

const order = (id: number, status: OrderWithItems["status"], stockCounted: boolean, items: Record<string, number>): OrderWithItems => ({
  id, token: `t${id}`, status, stockCounted, customerName: "X", phone: "5493810000000", pickupPoint: "sur", fulfillment: "retiro",
  address: null, notes: null, paymentMethod: "efectivo", totalUnits: 0, subtotal: 0, deliveryFee: null, depositDue: 0, depositPaid: 0,
  createdAt: new Date(), updatedAt: new Date(),
  items: Object.entries(items).map(([variety, quantity]) => ({ orderId: id, variety, quantity })),
});

describe("computeStock", () => {
  const movements = [
    { variety: "carne", quantity: 48 },
    { variety: "carne", quantity: -2 }, // ajuste por rotura
    { variety: "pollo", quantity: 24 },
  ];

  it("descuenta solo confirmados/listos/entregados con stockCounted y separa la demanda pendiente", () => {
    const s = computeStock(movements, [
      order(1, "confirmado", true, { carne: 12 }),
      order(2, "listo", true, { carne: 6, pollo: 6 }),
      order(3, "entregado", true, { pollo: 6 }),
      order(4, "esperando_sena", false, { carne: 18 }),
      order(5, "cancelado", true, { carne: 100 }),       // cancelado: no descuenta
      order(6, "confirmado", false, { carne: 100 }),     // confirmado antes de existir el stock
    ]);
    expect(s.enabled).toBe(true);
    expect(s.byVariety.carne).toMatchObject({ loaded: 46, committed: 18, available: 28, pending: 18, afterPending: 10 });
    expect(s.byVariety.pollo).toMatchObject({ loaded: 24, committed: 12, available: 12, pending: 0 });
    expect(s.byVariety.caprese.available).toBe(0);
  });

  it("puede quedar negativo (avisa cuánto falta) y detecta faltantes por pedido", () => {
    const s = computeStock([{ variety: "carne", quantity: 6 }], [order(1, "confirmado", true, { carne: 12 })]);
    expect(s.byVariety.carne.available).toBe(-6);
    expect(shortages(order(2, "esperando_sena", false, { carne: 6, pollo: 6 }), s.byVariety)).toEqual([
      { variety: "carne", name: "Carne", missing: 12 },
      { variety: "pollo", name: "Pollo", missing: 6 },
    ]);
  });

  it("sin movimientos el control está apagado", () => {
    expect(computeStock([], []).enabled).toBe(false);
  });
});
