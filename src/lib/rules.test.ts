import { describe, expect, it } from "vitest";
import type { OrderWithItems } from "./db/schema";
import { orderTotals } from "./orders";
import { normalizeArPhone } from "./phone";
import { quote, sanitizeCart, unitsLabel } from "./pricing";
import { canTransition, initialStatus } from "./status";
import { summarize } from "./summary";

describe("quote", () => {
  it("rechaza menos de media docena", () => {
    expect(quote({ carne: 5 }).isValid).toBe(false);
    expect(quote({}).missingToStep).toBe(6);
  });

  it("media docena mezclada sin promo", () => {
    const q = quote({ carne: 3, pollo: 3 });
    expect(q).toMatchObject({ units: 6, isValid: true, promo: false, subtotal: 7500, deposit: 3750 });
  });

  it("exige múltiplos de 6 e informa cuánto falta", () => {
    const q = quote({ carne: 10 });
    expect(q.isValid).toBe(false);
    expect(q.missingToStep).toBe(2);
  });

  it("docena y media sin promo", () => {
    expect(quote({ carne: 12, caprese: 6 }).subtotal).toBe(22_500);
  });

  it("promo desde 2 docenas, aunque sean variedades mezcladas", () => {
    const q = quote({ carne: 8, pollo: 8, sfijas: 8 });
    expect(q).toMatchObject({ units: 24, promo: true, subtotal: 28_000, deposit: 14_000 });
  });

  it("promo con media docena extra", () => {
    expect(quote({ carne: 30 }).subtotal).toBe(35_000);
  });

  it("descarta variedades desconocidas y cantidades inválidas", () => {
    expect(sanitizeCart({ carne: "6", pizza: 12, pollo: -3, caprese: 1.5 })).toEqual({ carne: 6 });
  });

  it("etiquetas de cantidad", () => {
    expect(unitsLabel(6)).toBe("media docena");
    expect(unitsLabel(18)).toBe("1 docena y media");
    expect(unitsLabel(24)).toBe("2 docenas");
  });
});

describe("normalizeArPhone", () => {
  it.each([
    ["381 5551234", "5493815551234"],
    ["0381-15-555-1234", "5493815551234"],
    ["+54 9 381 555 1234", "5493815551234"],
    ["11 2345 6789", "5491123456789"],
    ["011 15 2345 6789", "5491123456789"],
  ])("%s → %s", (input, expected) => expect(normalizeArPhone(input)).toBe(expected));

  it("rechaza números incompletos", () => expect(normalizeArPhone("5551234")).toBeNull());
});

describe("estados", () => {
  it("delivery nace a cotizar y retiro esperando seña", () => {
    expect(initialStatus("delivery")).toBe("a_cotizar");
    expect(initialStatus("retiro")).toBe("esperando_sena");
  });

  it("no permite saltear la seña", () => {
    expect(canTransition("a_cotizar", "confirmado")).toBe(false);
    expect(canTransition("esperando_sena", "confirmado")).toBe(true);
    expect(canTransition("entregado", "cancelado")).toBe(false);
    expect(canTransition("confirmado", "listo")).toBe(true);
    expect(canTransition("listo", "entregado")).toBe(true);
    expect(canTransition("esperando_sena", "listo")).toBe(false);
    expect(canTransition("entregado", "listo")).toBe(true);
  });
});

describe("totales y resumen", () => {
  const base = {
    token: "x",
    phone: "5493815551234",
    notes: null,
    paymentMethod: "transferencia" as const,
    depositPaid: 0,
    stockCounted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const orders: OrderWithItems[] = [
    {
      ...base, id: 1, status: "confirmado", customerName: "Ana", pickupPoint: "sur", fulfillment: "delivery",
      address: "Calle 1", totalUnits: 24, subtotal: 28_000, deliveryFee: 2_000, depositDue: 14_000, depositPaid: 14_000,
      items: [{ orderId: 1, variety: "carne", quantity: 12 }, { orderId: 1, variety: "pollo", quantity: 12 }],
    },
    {
      ...base, id: 2, status: "esperando_sena", customerName: "Beto", pickupPoint: "modelo", fulfillment: "retiro",
      address: null, totalUnits: 6, subtotal: 7_500, deliveryFee: null, depositDue: 3_750,
      items: [{ orderId: 2, variety: "carne", quantity: 6 }],
    },
    {
      ...base, id: 3, status: "cancelado", customerName: "Caro", pickupPoint: "sur", fulfillment: "retiro",
      address: null, totalUnits: 12, subtotal: 15_000, deliveryFee: null, depositDue: 7_500,
      items: [{ orderId: 3, variety: "caprese", quantity: 12 }],
    },
  ];

  it("saldo incluye envío y descuenta seña", () => {
    expect(orderTotals(orders[0])).toMatchObject({ total: 30_000, balance: 16_000, feePending: false });
    expect(orderTotals({ ...orders[0], deliveryFee: null })).toMatchObject({ feePending: true, total: 28_000 });
  });

  it("agrega por variedad y punto, ignorando cancelados", () => {
    const s = summarize(orders);
    const carne = s.varieties.find((v) => v.id === "carne")!;
    expect(carne).toMatchObject({ active: 18, confirmed: 12, byPoint: { sur: 12, modelo: 6 } });
    expect(s.varieties.find((v) => v.id === "caprese")!.active).toBe(0);
    expect(s.totals).toMatchObject({ active: 30, confirmed: 24 });
    expect(s.money).toEqual({ sold: 37_500, depositsCollected: 14_000, balanceToCollect: 23_500 });
    expect(s.byStatus.cancelado).toBe(1);
  });

  it("la tabla por variedad sigue el filtro de estado; caja y contadores no", () => {
    const soloEspera = summarize(orders, { statuses: ["esperando_sena"] });
    expect(soloEspera.totals.active).toBe(6);
    expect(soloEspera.varieties.find((v) => v.id === "carne")!.byPoint).toMatchObject({ sur: 0, modelo: 6 });
    const cancelados = summarize(orders, { statuses: ["cancelado"] });
    expect(cancelados.varieties.find((v) => v.id === "caprese")!.active).toBe(12);
    expect(cancelados.money).toEqual(summarize(orders).money);
    expect(cancelados.byStatus).toEqual(summarize(orders).byStatus);
  });
});
