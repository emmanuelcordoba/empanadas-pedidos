import "server-only";

/** Variables de la venta. Se leen en tiempo de request, no de build. */
export function saleSettings() {
  const cutoffRaw = process.env.ORDERS_CUTOFF;
  const cutoff = cutoffRaw ? new Date(cutoffRaw) : null;
  return {
    cutoff: cutoff && !Number.isNaN(cutoff.getTime()) ? cutoff : null,
    cutoffLabel: process.env.CUTOFF_LABEL ?? "",
    deliveryDayLabel: process.env.DELIVERY_DAY_LABEL ?? "",
    whatsapp: process.env.WHATSAPP_NUMBER ?? "",
    transferAlias: process.env.TRANSFER_ALIAS ?? "",
    transferHolder: process.env.TRANSFER_HOLDER ?? "",
  };
}

export function ordersOpen(now = new Date()): boolean {
  const { cutoff } = saleSettings();
  return cutoff === null || now < cutoff;
}
