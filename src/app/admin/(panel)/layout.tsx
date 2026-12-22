import type { Metadata } from "next";
import Link from "next/link";
import { pointName, PICKUP_POINTS } from "@/lib/config";
import { requireUser } from "@/lib/auth";
import { logout } from "../auth-actions";

export const metadata: Metadata = { title: "Panel · Empanadas", robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const link = "text-crema/85 hover:text-mostaza";

  return (
    <div className="min-h-dvh">
      <nav className="no-print bg-brasa text-crema">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          {isAdmin ? (
            <>
              <Link href="/admin" className="font-display text-xl font-extrabold">
                Pedidos
              </Link>
              {PICKUP_POINTS.map((p) => (
                <Link key={p.id} href={`/admin/hoja/${p.id}`} className={link}>
                  Hoja {p.name}
                </Link>
              ))}
              <Link href="/admin/stock" className={link}>
                Stock
              </Link>
              <Link href="/admin/proveedor" className={link}>
                Proveedor
              </Link>
              <Link href="/admin/usuarios" className={link}>
                Usuarios
              </Link>
            </>
          ) : (
            <Link href={`/admin/hoja/${user.pickupPoint}`} className="font-display text-xl font-extrabold">
              Hoja {pointName(user.pickupPoint ?? "")}
            </Link>
          )}
          <div className="ml-auto flex items-center gap-4 text-sm">
            <Link href="/admin/cuenta" className={link}>
              {user.name}
            </Link>
            <form action={logout}>
              <button type="submit" className="text-crema/70 hover:text-crema">
                Salir
              </button>
            </form>
          </div>
        </div>
      </nav>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
