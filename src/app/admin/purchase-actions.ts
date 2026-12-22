"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { SUPPLIER_PRICE_PER_DOZEN, VARIETY_IDS } from "@/lib/config";
import { db } from "@/lib/db";
import { purchaseOrderItems, purchaseOrders, stockMovements } from "@/lib/db/schema";
import { dozensToUnits } from "@/lib/purchase";

export type PurchaseFormState = { ok?: string; error?: string };

const price = z.coerce.number().int().min(0).max(10_000_000);
const poId = z.coerce.number().int().positive();

const done = () => revalidatePath("/admin", "layout");

export async function createPurchaseOrder(_prev: PurchaseFormState, formData: FormData): Promise<PurchaseFormState> {
  const user = await requireAdmin();
  const items: { variety: string; quantity: number; pricePerDozen: number }[] = [];
  for (const id of VARIETY_IDS) {
    // Cantidades en docenas, de a media docena (como trabaja el proveedor); se guardan en unidades.
    const q = dozensToUnits(formData.get(`doc_${id}`));
    const p = price.safeParse(formData.get(`price_${id}`) || SUPPLIER_PRICE_PER_DOZEN[id]);
    if (q === null) return { error: "Las cantidades van en docenas, de a media docena (ej.: 1, 1.5, 2)." };
    if (!p.success) return { error: "Revisá los precios: tienen que ser números enteros positivos." };
    if (q > 0) items.push({ variety: id, quantity: q, pricePerDozen: p.data });
  }
  if (items.length === 0) return { error: "Cargá al menos una variedad." };

  const expectedAt = z.string().trim().max(80).optional().parse((formData.get("expectedAt") as string) || undefined);
  const note = z.string().trim().max(300).optional().parse((formData.get("note") as string) || undefined);

  const id = await db.transaction(async (tx) => {
    const [po] = await tx
      .insert(purchaseOrders)
      .values({ expectedAt: expectedAt ?? null, note: note ?? null, createdBy: user.id })
      .returning({ id: purchaseOrders.id });
    await tx.insert(purchaseOrderItems).values(items.map((it) => ({ ...it, purchaseOrderId: po.id })));
    return po.id;
  });
  done();
  return { ok: `Pedido al proveedor #${id} registrado. Cuando llegue, marcalo como recibido para sumarlo al stock.` };
}

/**
 * Recepción: guarda lo que efectivamente llegó y lo suma al stock como compras
 * vinculadas al pedido. Atómico y con bloqueo optimista sobre el estado.
 */
export async function receivePurchaseOrder(formData: FormData) {
  const user = await requireAdmin();
  const id = poId.parse(formData.get("id"));

  await db.transaction(async (tx) => {
    const po = await tx.query.purchaseOrders.findFirst({ where: eq(purchaseOrders.id, id), with: { items: true } });
    if (!po || po.status !== "pendiente") throw new Error("El pedido ya no está pendiente; recargá la página.");

    const updated = await tx
      .update(purchaseOrders)
      .set({ status: "recibido", receivedAt: new Date(), receivedBy: user.id })
      .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.status, "pendiente")))
      .returning({ id: purchaseOrders.id });
    if (updated.length === 0) throw new Error("Otra persona recibió este pedido al mismo tiempo.");

    const movements: (typeof stockMovements.$inferInsert)[] = [];
    for (const it of po.items) {
      const raw = formData.get(`recv_doc_${it.variety}`);
      const received = raw === null ? it.quantity : dozensToUnits(raw);
      if (received === null) throw new Error("Lo recibido va en docenas, de a media docena.");
      await tx
        .update(purchaseOrderItems)
        .set({ receivedQuantity: received })
        .where(and(eq(purchaseOrderItems.purchaseOrderId, id), eq(purchaseOrderItems.variety, it.variety)));
      if (received > 0) {
        movements.push({ variety: it.variety, quantity: received, kind: "compra", note: `Pedido proveedor #${id}`, userId: user.id, purchaseOrderId: id });
      }
    }
    if (movements.length > 0) await tx.insert(stockMovements).values(movements);
  });
  done();
}

/** Deshace una recepción: quita del stock lo que había sumado y vuelve a "pendiente". */
export async function undoPurchaseReception(formData: FormData) {
  await requireAdmin();
  const id = poId.parse(formData.get("id"));
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(purchaseOrders)
      .set({ status: "pendiente", receivedAt: null, receivedBy: null })
      .where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.status, "recibido")))
      .returning({ id: purchaseOrders.id });
    if (updated.length === 0) return;
    await tx.delete(stockMovements).where(eq(stockMovements.purchaseOrderId, id));
    await tx.update(purchaseOrderItems).set({ receivedQuantity: null }).where(eq(purchaseOrderItems.purchaseOrderId, id));
  });
  done();
}

export async function setPurchaseOrderCancelled(formData: FormData) {
  await requireAdmin();
  const { id, cancel } = z.object({ id: poId, cancel: z.enum(["1", "0"]) }).parse(Object.fromEntries(formData));
  const [from, to] = cancel === "1" ? (["pendiente", "cancelado"] as const) : (["cancelado", "pendiente"] as const);
  await db.update(purchaseOrders).set({ status: to }).where(and(eq(purchaseOrders.id, id), eq(purchaseOrders.status, from)));
  done();
}
