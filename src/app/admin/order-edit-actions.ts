"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { orderEvents, orderItems, orders } from "@/lib/db/schema";
import { planOrderUpdate } from "@/lib/order-edit";
import { parseOrderForm, type OrderErrors } from "@/lib/order-input";

export type EditOrderState = { errors?: OrderErrors };

const Meta = z.object({
  id: z.coerce.number().int().positive(),
  // Bloqueo optimista: la versión que se estaba editando.
  updatedAt: z.string().min(1),
  deliveryFee: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .pipe(z.number().int().min(0).max(10_000_000).nullable()),
});

export async function updateOrder(_prev: EditOrderState, formData: FormData): Promise<EditOrderState> {
  const user = await requireAdmin();

  const meta = Meta.safeParse({
    id: formData.get("id"),
    updatedAt: formData.get("updatedAt"),
    deliveryFee: formData.get("deliveryFee") ?? "",
  });
  if (!meta.success) return { errors: { deliveryFee: "Revisá el costo de envío" } };

  const parsed = parseOrderForm(formData);
  if (!parsed.ok) return { errors: parsed.errors };

  const current = await db.query.orders.findFirst({ where: eq(orders.id, meta.data.id), with: { items: true } });
  if (!current) return { errors: { form: "El pedido no existe." } };
  if (current.status === "entregado") return { errors: { form: "Un pedido entregado no se puede editar. Deshacé la entrega primero." } };
  if (current.updatedAt.toISOString() !== meta.data.updatedAt) {
    return { errors: { form: "Alguien cambió este pedido mientras lo editabas. Recargá la página y volvé a aplicar tus cambios." } };
  }

  const plan = planOrderUpdate(current, parsed.data, parsed.cart, parsed.quote, meta.data.deliveryFee);
  if (plan.changes.length === 0) redirect(`/admin#pedido-${current.id}`);

  const saved = await db.transaction(async (tx) => {
    const updated = await tx
      .update(orders)
      .set({ ...plan.patch, status: plan.status, updatedAt: new Date() })
      // Postgres guarda microsegundos y Date solo milisegundos: se compara truncado.
      .where(and(eq(orders.id, current.id), sql`date_trunc('milliseconds', ${orders.updatedAt}) = ${current.updatedAt.toISOString()}::timestamptz`))
      .returning({ id: orders.id });
    if (updated.length === 0) return false;

    await tx.delete(orderItems).where(eq(orderItems.orderId, current.id));
    await tx.insert(orderItems).values(plan.items.map((it) => ({ orderId: current.id, ...it })));
    await tx.insert(orderEvents).values({
      orderId: current.id,
      fromStatus: current.status,
      toStatus: plan.status,
      note: `Editado: ${plan.changes.join("; ")}`.slice(0, 1000),
      userId: user.id,
    });
    return true;
  });
  if (!saved) return { errors: { form: "Alguien cambió este pedido mientras lo editabas. Recargá la página." } };

  revalidatePath("/admin", "layout");
  revalidatePath(`/pedido/${current.token}`);
  redirect(`/admin#pedido-${current.id}`);
}
