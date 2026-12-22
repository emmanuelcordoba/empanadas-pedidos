import { relations } from "drizzle-orm";
import { boolean, index, integer, pgEnum, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { FULFILLMENTS, PAYMENT_METHODS } from "../config";
import { ORDER_STATUSES } from "../status";

// Variedades y puntos de retiro quedan como text validado en la app:
// así agregar una variedad no requiere migración.
export const orderStatus = pgEnum("order_status", ORDER_STATUSES);
export const fulfillment = pgEnum("fulfillment", FULFILLMENTS);
export const paymentMethod = pgEnum("payment_method", PAYMENT_METHODS);
export const userRole = pgEnum("user_role", ["admin", "cadete"]);

export const users = pgTable(
  "users",
  {
    id: serial().primaryKey(),
    name: text().notNull(),
    /** Siempre en minúsculas (se normaliza al guardar). */
    email: text().notNull(),
    passwordHash: text().notNull(),
    role: userRole().notNull(),
    /** Solo cadetes: el punto cuya hoja de ruta ven. */
    pickupPoint: text(),
    active: boolean().notNull().default(true),
    /** Se incrementa al cambiar contraseña o desactivar: invalida las sesiones abiertas. */
    sessionVersion: integer().notNull().default(1),
    lastLoginAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_lower_unique").on(sql`lower(${t.email})`)],
);

export const orders = pgTable(
  "orders",
  {
    id: serial().primaryKey(),
    /** Token público e impredecible para que el cliente vea su pedido sin login. */
    token: text().notNull().unique(),
    status: orderStatus().notNull(),
    customerName: text().notNull(),
    phone: text().notNull(),
    pickupPoint: text().notNull(),
    fulfillment: fulfillment().notNull(),
    address: text(),
    notes: text(),
    paymentMethod: paymentMethod().notNull(),
    totalUnits: integer().notNull(),
    subtotal: integer().notNull(),
    /** null = todavía no cotizado (solo delivery). */
    deliveryFee: integer(),
    depositDue: integer().notNull(),
    depositPaid: integer().notNull().default(0),
    /**
     * true cuando el pedido se confirmó con el control de stock activo: sus unidades se descuentan
     * mientras esté confirmado/listo/entregado. Los confirmados antes de existir el stock quedan en false.
     */
    stockCounted: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.status), index().on(t.pickupPoint), index().on(t.createdAt)],
);

export const orderItems = pgTable(
  "order_items",
  {
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variety: text().notNull(),
    quantity: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.variety] })],
);

/**
 * Movimientos de stock por variedad (en unidades): compras al proveedor (+) y ajustes (+/−).
 * El disponible no se guarda: se calcula como movimientos − pedidos confirmados que descuentan.
 */
export const stockMovementKind = pgEnum("stock_movement_kind", ["compra", "ajuste"]);

/** Pedidos al proveedor: se encargan (pendiente) y al recibirse generan movimientos de stock. */
export const purchaseOrderStatus = pgEnum("purchase_order_status", ["pendiente", "recibido", "cancelado"]);

export const purchaseOrders = pgTable(
  "purchase_orders",
  {
    id: serial().primaryKey(),
    status: purchaseOrderStatus().notNull().default("pendiente"),
    /** Fecha de entrega acordada con el proveedor (texto libre corto, ej. "23/12 a la mañana"). */
    expectedAt: text(),
    note: text(),
    createdBy: integer().references(() => users.id, { onDelete: "set null" }),
    receivedBy: integer().references(() => users.id, { onDelete: "set null" }),
    receivedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.status)],
);

export const purchaseOrderItems = pgTable(
  "purchase_order_items",
  {
    purchaseOrderId: integer()
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    variety: text().notNull(),
    /** Unidades encargadas. */
    quantity: integer().notNull(),
    /** Unidades que efectivamente llegaron (null hasta recibir). */
    receivedQuantity: integer(),
    pricePerDozen: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.purchaseOrderId, t.variety] })],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: serial().primaryKey(),
    variety: text().notNull(),
    quantity: integer().notNull(),
    kind: stockMovementKind().notNull(),
    note: text(),
    userId: integer().references(() => users.id, { onDelete: "set null" }),
    /** Si el movimiento viene de recibir un pedido al proveedor (permite deshacer la recepción). */
    purchaseOrderId: integer().references(() => purchaseOrders.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.variety), index().on(t.purchaseOrderId)],
);

/** Historial de cambios de estado: quién cambió qué y cuándo (auditoría simple). */
export const orderEvents = pgTable(
  "order_events",
  {
    id: serial().primaryKey(),
    orderId: integer()
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    fromStatus: orderStatus(),
    toStatus: orderStatus().notNull(),
    note: text(),
    /** Quién hizo el cambio (null = el cliente o el sistema). */
    userId: integer().references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.orderId)],
);

export const ordersRelations = relations(orders, ({ many }) => ({
  items: many(orderItems),
  events: many(orderEvents),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
}));

export const orderEventsRelations = relations(orderEvents, ({ one }) => ({
  order: one(orders, { fields: [orderEvents.orderId], references: [orders.id] }),
  user: one(users, { fields: [orderEvents.userId], references: [users.id] }),
}));

export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderWithItems = Order & { items: OrderItem[] };
export type User = typeof users.$inferSelect;
export type StockMovement = typeof stockMovements.$inferSelect;
export type UserRole = User["role"];

export const stockMovementsRelations = relations(stockMovements, ({ one }) => ({
  user: one(users, { fields: [stockMovements.userId], references: [users.id] }),
}));

export const purchaseOrdersRelations = relations(purchaseOrders, ({ many }) => ({
  items: many(purchaseOrderItems),
}));

export const purchaseOrderItemsRelations = relations(purchaseOrderItems, ({ one }) => ({
  purchaseOrder: one(purchaseOrders, { fields: [purchaseOrderItems.purchaseOrderId], references: [purchaseOrders.id] }),
}));

export type PurchaseOrder = typeof purchaseOrders.$inferSelect;
export type PurchaseOrderItem = typeof purchaseOrderItems.$inferSelect;
export type PurchaseOrderWithItems = PurchaseOrder & { items: PurchaseOrderItem[] };
