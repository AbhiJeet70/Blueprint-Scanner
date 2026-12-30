import { z } from "zod";
import { db } from "./db.ts";
import { ROLES } from "./types.ts";

export const MAX_LISTS = 100;
export const MAX_LIST_BYTES = 500_000;

const id = z.number().int();
const text = z.string().max(2_000);
const side = z.number().min(0).max(1000);
/** Only the tables and the notes about them. The page image, its crops and the request are never saved. */
const savedData = z.object({
  tables: z.array(z.object({
    id,
    title: text,
    box: z.object({ left: side, top: side, right: side, bottom: side }).nullable(),
    columns: z.array(z.object({ name: text, role: z.enum(ROLES) })).max(60),
    rows: z.array(z.object({ id, cells: z.array(text).max(60) })).max(2_000),
  })).min(1).max(40),
  decisions: z.array(z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("changed"), rowId: id, column: id, from: text, to: text, reason: text }),
    z.object({ kind: z.literal("confirmed"), rowId: id, reason: text }),
    z.object({ kind: z.literal("ask"), rowId: id, reason: text }),
  ])).max(4_000),
  approved: z.array(id).max(4_000),
});
export const newList = z.object({ name: z.string().trim().min(1).max(200), data: savedData });
export const listChange = z.object({ data: savedData });
export type SavedData = z.infer<typeof savedData>;
export type Saved = { id: string; name: string; data: SavedData };
export type Summary = { id: string; name: string; rows: number; updated: Date };

const isId = (value: string) => z.uuid().safeParse(value).success;

// Every query names the owner, so one person can never reach another's list.

export async function addList(owner: string, name: string, data: SavedData): Promise<string | null> {
  const { rows } = await db().query<{ id: string }>(
    "insert into parts_list (owner, name, data) select $1, $2, $3 where (select count(*) from parts_list where owner = $1) < $4 returning id",
    [owner, name, JSON.stringify(data), MAX_LISTS],
  );
  return rows[0]?.id ?? null;
}

export async function changeList(owner: string, list: string, data: SavedData): Promise<boolean> {
  if (!isId(list)) return false;
  const { rowCount } = await db().query("update parts_list set data = $3, updated_at = now() where owner = $1 and id = $2", [owner, list, JSON.stringify(data)]);
  return rowCount === 1;
}

export async function getList(owner: string, list: string): Promise<Saved | null> {
  if (!isId(list)) return null;
  const { rows } = await db().query<Saved>("select id, name, data from parts_list where owner = $1 and id = $2", [owner, list]);
  return rows[0] ?? null;
}

export async function allLists(owner: string): Promise<Summary[]> {
  const { rows } = await db().query<Summary>(
    `select id, name, updated_at as updated,
       -- A row with one filled cell is a heading, as in isHeading.
       (select count(*)::int from jsonb_array_elements(data -> 'tables') t, jsonb_array_elements(t -> 'rows') r
         where jsonb_array_length(t -> 'columns') <= 2
            or (select count(*) from jsonb_array_elements_text(r -> 'cells') c where trim(c) <> '') <> 1) as rows
     from parts_list where owner = $1 order by updated_at desc`,
    [owner],
  );
  return rows;
}

export async function deleteList(owner: string, list: string): Promise<boolean> {
  if (!isId(list)) return false;
  return (await db().query("delete from parts_list where owner = $1 and id = $2", [owner, list])).rowCount === 1;
}

export const deleteAllLists = (owner: string) => db().query("delete from parts_list where owner = $1", [owner]);
