/**
 * Catálogo y reglas comerciales. Es la única fuente de verdad:
 * el front lo usa para mostrar y el servidor para recalcular (nunca se confía en el cliente).
 */

export const VARIETIES = [
  { id: "carne", name: "Carne" },
  { id: "pollo", name: "Pollo" },
  { id: "ternera-muzza", name: "Ternera y muzza" },
  { id: "jamon-muzza", name: "Jamón y muzza" },
  { id: "cebolla-muzza", name: "Cebolla y muzza" },
  { id: "caprese", name: "Caprese" },
  { id: "sfijas", name: "Sfijas" },
] as const;

export type VarietyId = (typeof VARIETIES)[number]["id"];
export const VARIETY_IDS = VARIETIES.map((v) => v.id) as [VarietyId, ...VarietyId[]];

export const PICKUP_POINTS = [
  { id: "sur", name: "Barrio Sur" },
  { id: "modelo", name: "Barrio Modelo" },
] as const;

export type PickupPointId = (typeof PICKUP_POINTS)[number]["id"];
export const PICKUP_POINT_IDS = PICKUP_POINTS.map((p) => p.id) as [PickupPointId, ...PickupPointId[]];

export const PRICING = {
  /** Precio de la docena sin promo (ARS). */
  dozen: 15_000,
  /** Precio de la docena con promo (ARS). */
  promoDozen: 14_000,
  /** Desde cuántas unidades aplica la promo (2 docenas, variedades mezcladas). */
  promoMinUnits: 24,
  /** Pedido mínimo: media docena. */
  minUnits: 6,
  /** El total se arma de a media docena, mezclando variedades. */
  step: 6,
  /** Seña sobre el valor de las empanadas (el envío se cobra al entregar). */
  depositRate: 0.5,
  /** Tope por pedido, para frenar errores de tipeo y abuso. */
  maxUnits: 240,
} as const;

/** Precio sugerido del proveedor por docena (ARS). Se puede cambiar en cada pedido al proveedor. */
export const SUPPLIER_PRICE_PER_DOZEN: Record<VarietyId, number> = {
  carne: 9_300,
  "ternera-muzza": 9_300,
  "jamon-muzza": 9_300,
  pollo: 8_400,
  "cebolla-muzza": 8_400,
  caprese: 8_400,
  sfijas: 8_400,
};

export const FULFILLMENTS = ["retiro", "delivery"] as const;
export type Fulfillment = (typeof FULFILLMENTS)[number];

export const PAYMENT_METHODS = ["transferencia", "efectivo"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const varietyName = (id: string) => VARIETIES.find((v) => v.id === id)?.name ?? id;
export const pointName = (id: string) => PICKUP_POINTS.find((p) => p.id === id)?.name ?? id;
