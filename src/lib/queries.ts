import "server-only";
import { desc } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "./db";
import { orders, purchaseOrders, stockMovements, users } from "./db/schema";

/**
 * Para una venta de fin de semana (cientos de pedidos como mucho) traer todo y filtrar en memoria
 * es más simple y suficientemente rápido. Si crece, mover filtros y agregados a SQL.
 */
export function getAllOrders() {
  return db.query.orders.findMany({ with: { items: true }, orderBy: [desc(orders.createdAt)] });
}

/** Movimientos de stock, del más nuevo al más viejo (con quién los cargó). */
export function getStockMovements() {
  return db.query.stockMovements.findMany({
    with: { user: { columns: { name: true } } },
    orderBy: [desc(stockMovements.createdAt), desc(stockMovements.id)],
  });
}

/** Pedidos al proveedor con sus ítems, del más nuevo al más viejo. */
export function getPurchaseOrders() {
  return db.query.purchaseOrders.findMany({ with: { items: true }, orderBy: [desc(purchaseOrders.createdAt)] });
}

/** id → nombre de los usuarios (para mostrar quién hizo qué). */
export async function getUserNames(): Promise<Record<number, string>> {
  const rows = await db.select({ id: users.id, name: users.name }).from(users);
  return Object.fromEntries(rows.map((u) => [u.id, u.name]));
}

/** Origen público (https://dominio) para armar links al cliente desde el panel. */
export async function publicOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
