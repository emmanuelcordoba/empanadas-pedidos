import type { Metadata } from "next";
import Link from "next/link";
import { PICKUP_POINTS } from "@/lib/config";
import { requireAdmin } from "@/lib/auth";
import { logout } from "../auth-actions";

export const metadata: Metadata = { title: "Panel · Empanadas", robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="min-h-dvh">
      <nav className="no-print bg-brasa text-crema">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <Link href="/admin" className="font-display text-xl font-extrabold">
            Pedidos
          </Link>
          {PICKUP_POINTS.map((p) => (
            <Link key={p.id} href={`/admin/hoja/${p.id}`} className="text-crema/85 hover:text-mostaza">
              Hoja {p.name}
            </Link>
          ))}
          <form action={logout} className="ml-auto">
            <button type="submit" className="text-sm text-crema/70 hover:text-crema">
              Salir
            </button>
          </form>
        </div>
      </nav>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
