import { z } from "zod";
import { ROLES, type Box, type Column } from "./types.ts";

export const MAX_TABLES = 6;
export const MAX_ROWS = 200;
const MAX_COLUMNS = 30;

const text = (limit: number) =>
  z
    .union([z.string(), z.number(), z.boolean(), z.null()])
    .optional()
    .transform((value) => (value == null ? "" : String(value).trim().slice(0, limit)));

function parseJson(reply: string): unknown {
  const fenced = reply.trim().match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return JSON.parse(fenced ? fenced[1]! : reply);
}

const edge = z.number().min(0).max(1000);
const edges = z.tuple([edge, edge, edge, edge]);
const toBox = ([top, left, bottom, right]: z.infer<typeof edges>): Box => ({ left, top, right, bottom });
const isUsable = (box: Box) => box.right - box.left >= 5 && box.bottom - box.top >= 5;
const locations = z.object({
  tables: z.array(z.object({ title: text(120), box: edges })).max(40),
});

/** Read where the tables are. Boxes arrive as [top, left, bottom, right]. */
export function parseLocations(reply: string): { title: string; box: Box }[] {
  return locations
    .parse(parseJson(reply))
    .tables.map(({ title, box }) => ({ title, box: toBox(box) }))
    .filter(({ box }) => isUsable(box));
}

const tableReply = z.object({
  columns: z
    .array(z.object({ name: text(120), role: z.enum(ROLES).catch("other") }))
    .min(1)
    .max(MAX_COLUMNS),
  rows: z.array(z.array(text(500)).max(MAX_COLUMNS)).max(MAX_ROWS),
});

type Read = { columns: Column[]; rows: string[][] };
/** Turn a reply into a table, or throw. Broken JSON is never repaired by guessing. */
export const parseTable = (reply: string): Read => oneOfEachRole(tableReply.parse(parseJson(reply)));
export const parseTables = (reply: string): Read[] =>
  z.object({ tables: z.array(tableReply).max(40) }).parse(parseJson(reply)).tables.map(oneOfEachRole);

/** Read a whole page of tables. A table whose place is unclear is kept, without a box. */
export const parsePage = (reply: string): (Read & { title: string; box: Box | null })[] =>
  z
    .object({ tables: z.array(tableReply.extend({ title: text(120), box: edges.nullable().catch(null) })).max(40) })
    .parse(parseJson(reply))
    .tables.filter(({ rows }) => rows.length)
    .map(({ title, box, ...table }) => {
      const place = box && toBox(box);
      return { ...oneOfEachRole(table), title, box: place && isUsable(place) ? place : null };
    });

function oneOfEachRole(table: Read): Read {
  // Two columns cannot share a special role, or the checks would look in the wrong one.
  const used = new Set<string>();
  for (const column of table.columns) {
    if (used.has(column.role)) column.role = "other";
    else if (column.role !== "other") used.add(column.role);
  }
  return table;
}
