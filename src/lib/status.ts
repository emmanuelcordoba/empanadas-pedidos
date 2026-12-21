/**
 * Máquina de estados del pedido.
 *
 *   a_cotizar ──(costo de envío)──▶ esperando_sena ──(seña recibida)──▶ confirmado ──(llegó del proveedor)──▶ listo ──▶ entregado
 *        └──────────────┬──────────────────┴──────────────────────────────┴──────────────────────────┘
 *                       ▼
 *                   cancelado ──(reactivar)──▶ esperando_sena / a_cotizar
 *
 * Los pedidos con retiro nacen en "esperando_sena": no hay nada que cotizar.
 */

export const ORDER_STATUSES = ["a_cotizar", "esperando_sena", "confirmado", "listo", "entregado", "cancelado"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_META: Record<OrderStatus, { label: string; customer: string; tone: string }> = {
  a_cotizar: {
    label: "A cotizar envío",
    customer: "Recibimos tu pedido. En breve te pasamos el costo del envío por WhatsApp.",
    tone: "bg-sky-100 text-sky-900",
  },
  esperando_sena: {
    label: "Esperando seña",
    customer: "Para confirmar tu pedido, transferí o acercá la seña del 50%.",
    tone: "bg-amber-100 text-amber-900",
  },
  confirmado: {
    label: "Confirmado",
    customer: "¡Pedido confirmado!",
    tone: "bg-emerald-100 text-emerald-900",
  },
  listo: {
    label: "Listo para entregar",
    customer: "¡Tu pedido está listo! Te escribimos para coordinar la entrega.",
    tone: "bg-violet-100 text-violet-900",
  },
  entregado: {
    label: "Entregado",
    customer: "Pedido entregado. ¡Que lo disfrutes!",
    tone: "bg-stone-200 text-stone-800",
  },
  cancelado: {
    label: "Cancelado",
    customer: "Este pedido fue cancelado. Si es un error, escribinos.",
    tone: "bg-rose-100 text-rose-900",
  },
};

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  a_cotizar: ["esperando_sena", "cancelado"],
  esperando_sena: ["confirmado", "a_cotizar", "cancelado"],
  // confirmado → entregado se permite por si un pedido se entrega sin pasar por "listo".
  confirmado: ["listo", "entregado", "esperando_sena", "cancelado"],
  listo: ["entregado", "confirmado", "cancelado"],
  entregado: ["listo", "confirmado"],
  cancelado: ["a_cotizar", "esperando_sena"],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Estado inicial según la modalidad. */
export function initialStatus(fulfillment: "retiro" | "delivery"): OrderStatus {
  return fulfillment === "delivery" ? "a_cotizar" : "esperando_sena";
}

/** Estados que cuentan para producción y compras. */
export const ACTIVE_STATUSES: readonly OrderStatus[] = ["a_cotizar", "esperando_sena", "confirmado", "listo", "entregado"];
