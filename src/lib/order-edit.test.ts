import { describe, expect, it } from "vitest";
import type { OrderWithItems } from "./db/schema";
import { planOrderUpdate } from "./order-edit";
import type { OrderInput } from "./order-input";
import { quote, type Cart } from "./pricing";

const base: OrderWithItems = {
  id: 7,
  token: "t",
  status: "esperando_sena",
  customerName: "Ana",
  phone: "5493815551234",
  pickupPoint: "sur",
  fulfillment: "retiro",
  address: null,
  notes: null,
  paymentMethod: "transferencia",
  totalUnits: 12,
  subtotal: 15_000,
  deliveryFee: null,
  depositDue: 7_500,
  depositPaid: 0,
  stockCounted: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  items: [{ orderId: 7, variety: "carne", quantity: 12 }],
};
const input: OrderInput = { name: "Ana", phone: "5493815551234", pickupPoint: "sur", fulfillment: "retiro", paymentMethod: "transferencia" };
const plan = (o: Partial<OrderWithItems>, i: Partial<OrderInput>, cart: Cart, fee: number | null = null) =>
  planOrderUpdate({ ...base, ...o }, { ...input, ...i }, cart, quote(cart), fee);

describe("planOrderUpdate", () => {
  it("sin cambios no genera historial", () => {
    expect(plan({}, {}, { carne: 12 }).changes).toEqual([]);
  });

  it("recalcula precio, promo y seña al cambiar cantidades", () => {
    const p = plan({}, {}, { carne: 12, pollo: 12 });
    expect(p.patch).toMatchObject({ totalUnits: 24, subtotal: 28_000, depositDue: 14_000 });
    expect(p.changes).toEqual(["Pollo 0→12"]);
  });

  it("mantiene la seña en 0 si se confirmó sin seña", () => {
    const p = plan({ status: "confirmado", depositDue: 0 }, {}, { carne: 18 });
    expect(p.patch.depositDue).toBe(0);
    expect(p.status).toBe("confirmado");
  });

  it("pasar a delivery sin costo vuelve a 'a cotizar'; con costo queda esperando seña", () => {
    expect(plan({}, { fulfillment: "delivery", address: "Calle 123" }, { carne: 12 }).status).toBe("a_cotizar");
    const p = plan({}, { fulfillment: "delivery", address: "Calle 123" }, { carne: 12 }, 2000);
    expect(p.status).toBe("esperando_sena");
    expect(p.changes).toContain("Envío sin cotizar → $2000");
  });

  it("pasar de delivery a retiro borra dirección y envío, y sale de 'a cotizar'", () => {
    const p = plan({ status: "a_cotizar", fulfillment: "delivery", address: "Calle 123" }, { fulfillment: "retiro" }, { carne: 12 }, 1500);
    expect(p.patch).toMatchObject({ address: null, deliveryFee: null });
    expect(p.status).toBe("esperando_sena");
  });

  it("un confirmado no cambia de estado aunque se edite la entrega", () => {
    const p = plan({ status: "confirmado", depositPaid: 7_500 }, { fulfillment: "delivery", address: "Calle 123" }, { carne: 12 });
    expect(p.status).toBe("confirmado");
  });
});
