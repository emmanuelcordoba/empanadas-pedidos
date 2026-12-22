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

describe("pedidos al proveedor en el stock", () => {
  it("lo encargado no suma al disponible pero sí a 'con lo encargado', y la sugerencia cubre el faltante", async () => {
    const { suggestPurchase } = await import("./stock");
    const s = computeStock([{ variety: "carne", quantity: 12 }], [order(1, "confirmado", true, { carne: 24 }), order(2, "esperando_sena", false, { carne: 10, pollo: 6 })], [
      { variety: "carne", quantity: 6 },
    ]);
    expect(s.byVariety.carne).toMatchObject({ available: -12, afterPending: -22, ordered: 6, withOrdered: -16 });
    expect(suggestPurchase(s.rows)).toMatchObject({ carne: 18, pollo: 6, caprese: 0 }); // 16 → 18 (medias docenas)
  });
});

describe("purchaseTotals", () => {
  it("calcula unidades y costo por docena; recibido usa lo que llegó", async () => {
    const { purchaseTotals } = await import("./purchase");
    const items = [
      { purchaseOrderId: 1, variety: "carne", quantity: 48, receivedQuantity: 42, pricePerDozen: 9300 },
      { purchaseOrderId: 1, variety: "pollo", quantity: 42, receivedQuantity: 42, pricePerDozen: 8400 },
    ];
    expect(purchaseTotals({ status: "pendiente", items })).toEqual({ units: 90, cost: 37_200 + 29_400 });
    expect(purchaseTotals({ status: "recibido", items })).toEqual({ units: 84, cost: 32_550 + 29_400 });
  });
});

describe("docenas del proveedor", () => {
  it("convierte docenas de a media docena a unidades y rechaza fracciones raras", async () => {
    const { dozensToUnits, dozensShort } = await import("./purchase");
    expect(dozensToUnits("1.5")).toBe(18);
    expect(dozensToUnits("2,5")).toBe(30);
    expect(dozensToUnits("0.5")).toBe(6);
    expect(dozensToUnits("")).toBe(0);
    expect(dozensToUnits("1.25")).toBeNull();
    expect(dozensToUnits("-1")).toBeNull();
    expect(dozensShort(18)).toBe("1½");
    expect(dozensShort(6)).toBe("½");
    expect(dozensShort(48)).toBe("4");
  });
});

describe("offerStatus", () => {
  it("clasifica en disponible ahora, al llegar el proveedor o sin stock", async () => {
    const { offerStatus } = await import("./stock");
    const s = computeStock(
      [{ variety: "carne", quantity: 24 }, { variety: "pollo", quantity: 6 }],
      [order(1, "confirmado", true, { pollo: 6 }), order(2, "esperando_sena", false, { carne: 6 })],
      [{ variety: "carne", quantity: 12 }, { variety: "pollo", quantity: 12 }],
    );
    expect(offerStatus(s.byVariety.carne)).toEqual({ status: "ahora", now: 18, incoming: 12 });
    expect(offerStatus(s.byVariety.pollo)).toEqual({ status: "al_llegar", now: 0, incoming: 12 });
    expect(offerStatus(s.byVariety.caprese)).toEqual({ status: "sin_stock", now: 0, incoming: 0 });
  });
});
