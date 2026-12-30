import { Pool } from "pg";

let pool: Pool | undefined;

/** One small pool for each copy of the app. The free database has few connections and sleeps when it is not used. */
export const db = (): Pool =>
  (pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000 }));

/** Saved parts lists. Deleting a person deletes their lists. */
export const LISTS_TABLE = `
create table if not exists parts_list (
  id uuid primary key default gen_random_uuid(),
  owner text not null references "user"(id) on delete cascade,
  name text not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists parts_list_owner on parts_list (owner, updated_at desc);`;
