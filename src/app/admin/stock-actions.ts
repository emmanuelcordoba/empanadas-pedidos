"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { VARIETY_IDS } from "@/lib/config";
import { db } from "@/lib/db";
import { stockMovements } from "@/lib/db/schema";

export type StockFormState = { ok?: string; error?: string };

const qty = z.coerce.number().int().min(-10_000).max(10_000);

/**
 * Carga una compra al proveedor (solo positivos) o un ajuste (positivo o negativo),
 * con varias variedades a la vez. Un movimiento por variedad con cantidad distinta de 0.
 */
export async function addStockMovements(_prev: StockFormState, formData: FormData): Promise<StockFormState> {
  const user = await requireAdmin();
  const kind = z.enum(["compra", "ajuste"]).safeParse(formData.get("kind"));
  if (!kind.success) return { error: "Elegí si es una compra o un ajuste." };
  const note = z.string().trim().max(200).optional().parse((formData.get("note") as string) || undefined);

  const rows: { variety: string; quantity: number }[] = [];
  for (const id of VARIETY_IDS) {
    const raw = formData.get(`qty_${id}`);
    if (raw === null || String(raw).trim() === "") continue;
    const parsed = qty.safeParse(raw);
    if (!parsed.success) return { error: "Las cantidades tienen que ser números enteros." };
    if (parsed.data === 0) continue;
    if (kind.data === "compra" && parsed.data < 0) return { error: "Una compra no puede tener cantidades negativas. Usá «Ajuste» para descontar." };
    rows.push({ variety: id, quantity: parsed.data });
  }
  if (rows.length === 0) return { error: "Cargá al menos una cantidad." };

  await db.insert(stockMovements).values(rows.map((r) => ({ ...r, kind: kind.data, note: note ?? null, userId: user.id })));
  revalidatePath("/admin", "layout");
  const total = rows.reduce((a, r) => a + r.quantity, 0);
  return { ok: `${kind.data === "compra" ? "Compra" : "Ajuste"} registrado: ${total > 0 ? "+" : ""}${total} unidades en ${rows.length} variedad(es).` };
}
