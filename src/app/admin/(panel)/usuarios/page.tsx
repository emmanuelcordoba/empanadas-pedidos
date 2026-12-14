import { asc } from "drizzle-orm";
import { pointName, PICKUP_POINTS } from "@/lib/config";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { formatDateTime } from "@/lib/format";
import { setUserActive, updateUserRole } from "../../users-actions";
import { CreateUserForm, ResetPasswordForm } from "./forms";

export default async function UsersPage() {
  const me = await requireAdmin();
  const list = await db.query.users.findMany({ orderBy: [asc(users.createdAt)] });

  return (
    <div className="grid gap-6">
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <h1 className="font-display text-2xl font-extrabold">Nuevo usuario</h1>
        <p className="mb-4 text-sm text-stone-600">
          Admin: ve y gestiona todo. Cadete: solo la hoja de ruta de su punto, y puede marcar entregas.
        </p>
        <CreateUserForm />
      </section>

      <section className="overflow-x-auto rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="font-display text-xl font-extrabold">Usuarios</h2>
        <table className="mt-3 w-full min-w-[900px] text-left text-sm">
          <thead className="text-stone-500">
            <tr>
              <th className="py-2">Nombre</th>
              <th className="py-2">Rol y punto</th>
              <th className="py-2">Último acceso</th>
              <th className="py-2">Contraseña</th>
              <th className="py-2 text-right">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 align-middle">
            {list.map((u) => {
              const self = u.id === me.id;
              return (
                <tr key={u.id} className={u.active ? "" : "text-stone-400"}>
                  <td className="py-3">
                    <span className="font-semibold">{u.name}</span>
                    {self && <span className="ml-1 text-xs text-stone-500">(vos)</span>}
                    <span className="block text-stone-500">{u.email}</span>
                  </td>
                  <td className="py-3">
                    {self ? (
                      "Admin"
                    ) : (
                      <form action={updateUserRole} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="id" value={u.id} />
                        <select name="role" defaultValue={u.role} aria-label="Rol" className="rounded-lg border border-stone-300 px-2 py-1.5">
                          <option value="admin">Admin</option>
                          <option value="cadete">Cadete</option>
                        </select>
                        <select
                          name="pickupPoint"
                          defaultValue={u.pickupPoint ?? PICKUP_POINTS[0].id}
                          aria-label="Punto"
                          className="rounded-lg border border-stone-300 px-2 py-1.5"
                        >
                          {PICKUP_POINTS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="rounded-lg bg-stone-100 px-3 py-1.5 font-semibold">
                          Guardar
                        </button>
                        <span className="w-full text-xs text-stone-500">
                          Actual: {u.role === "admin" ? "admin" : `cadete · ${pointName(u.pickupPoint ?? "")}`}
                        </span>
                      </form>
                    )}
                  </td>
                  <td className="py-3">{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Nunca"}</td>
                  <td className="py-3">{self ? <a href="/admin/cuenta" className="underline">Mi cuenta</a> : <ResetPasswordForm id={u.id} />}</td>
                  <td className="py-3 text-right">
                    {self ? (
                      <span className="text-emerald-700">Activo</span>
                    ) : (
                      <form action={setUserActive}>
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="active" value={u.active ? "0" : "1"} />
                        <button
                          type="submit"
                          className={`rounded-lg px-3 py-1.5 font-semibold ${u.active ? "text-rose-700 hover:bg-rose-50" : "bg-emerald-50 text-emerald-800"}`}
                        >
                          {u.active ? "Desactivar" : "Reactivar"}
                        </button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}
