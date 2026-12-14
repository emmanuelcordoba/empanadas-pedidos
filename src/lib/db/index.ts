import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// En serverless cada instancia mantiene una sola conexión, y se reutiliza entre invocaciones.
// prepare:false es obligatorio detrás del pooler de Neon/PgBouncer en modo transacción.
const globalForDb = globalThis as unknown as { pg?: postgres.Sql };

const client =
  globalForDb.pg ??
  postgres(process.env.DATABASE_URL ?? "", {
    prepare: false,
    max: 1,
    idle_timeout: 20,
  });

if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema, casing: "snake_case" });
