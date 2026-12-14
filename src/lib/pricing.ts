import { PRICING, VARIETY_IDS, type VarietyId } from "./config";

export type Cart = Partial<Record<VarietyId, number>>;

export type Quote = {
  units: number;
  /** Unidades que faltan para completar la media docena (0 si está completa). */
  missingToStep: number;
  /** Unidades que faltan para la promo (0 si ya aplica). */
  missingToPromo: number;
  isValid: boolean;
  promo: boolean;
  pricePerDozen: number;
  subtotal: number;
  deposit: number;
};

/** Deja solo variedades conocidas con cantidades enteras positivas. */
export function sanitizeCart(input: Record<string, unknown>): Cart {
  const cart: Cart = {};
  for (const id of VARIETY_IDS) {
    const n = Number(input[id] ?? 0);
    if (Number.isInteger(n) && n > 0) cart[id] = n;
  }
  return cart;
}

export function quote(cart: Cart): Quote {
  const units = Object.values(cart).reduce((acc, n) => acc + (n ?? 0), 0);
  const remainder = units % PRICING.step;
  const missingToStep = units === 0 ? PRICING.minUnits : remainder === 0 ? 0 : PRICING.step - remainder;
  const promo = units >= PRICING.promoMinUnits;
  const pricePerDozen = promo ? PRICING.promoDozen : PRICING.dozen;
  const isValid = units >= PRICING.minUnits && remainder === 0 && units <= PRICING.maxUnits;

  // Se cobra por medias docenas completas: aritmética entera, sin decimales flotantes.
  const halfDozens = Math.floor(units / PRICING.step);
  const subtotal = halfDozens * (pricePerDozen / 2);
  const deposit = Math.ceil(subtotal * PRICING.depositRate);

  return {
    units,
    missingToStep,
    missingToPromo: Math.max(0, PRICING.promoMinUnits - units),
    isValid,
    promo,
    pricePerDozen,
    subtotal,
    deposit,
  };
}

/** Texto legible de la cantidad: "1 docena y media", "2 docenas", "media docena". */
export function unitsLabel(units: number): string {
  const dozens = Math.floor(units / 12);
  const half = units % 12 === 6;
  if (units % 6 !== 0) return `${units} unidades`;
  if (dozens === 0) return "media docena";
  const base = `${dozens} docena${dozens > 1 ? "s" : ""}`;
  return half ? `${base} y media` : base;
}
