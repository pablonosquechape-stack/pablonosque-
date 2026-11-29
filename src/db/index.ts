import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

function makeClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta la variable DATABASE_URL");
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
