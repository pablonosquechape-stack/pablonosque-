import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

function makeClient() {
  let url = process.env.DATABASE_URL;
  if (!url) {
    // Durante la compilación (next build) no hay base disponible: el cliente no se conecta hasta la primera consulta.
    if (process.env.NEXT_PHASE === "phase-production-build") url = "postgres://build:build@127.0.0.1:1/build";
    else throw new Error("Falta la variable DATABASE_URL");
  }
  return postgres(url, {
    max: Number(process.env.DB_POOL_SIZE ?? 10),
    // Supabase (pooler en modo transacción) no admite prepared statements
    prepare: process.env.DB_PREPARE === "false" ? false : true,
  });
}

const client = globalForDb.pg ?? makeClient();
if (process.env.NODE_ENV !== "production") globalForDb.pg = client;

export const db = drizzle(client, { schema });
export type DB = typeof db;
export { schema };
