import { z } from "zod";
import { ROLES, type Box, type Column, type Needed } from "./types.ts";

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

const place = edges.nullable().catch(null).transform((box) => (box && isUsable(toBox(box)) ? toBox(box) : null));
const position = z.number().int().min(1);
const needed = z.object({
  facts: z.array(z.object({ name: text(80), value: text(300), box: place })).max(40).catch([]),
  tables: z.array(z.object({ table: position, columns: z.array(position).max(MAX_COLUMNS) })).max(40).catch([]),
  missing: text(200).catch(""),
});

type PageReading = { tables: (Read & { title: string; box: Box | null })[]; needed: Needed | null };

/**
 * Read a whole page of tables, and what the person asked for if there is any.
 * A table whose place is unclear is kept, without a box. Table ids count from 1.
 */
export function parsePage(reply: string): PageReading {
  const page = z
    .object({
      tables: z.array(tableReply.extend({ title: text(120), box: place })).max(40),
      needed: needed.nullish().catch(null),
    })
    .parse(parseJson(reply));
  const kept = page.tables.filter(({ rows }) => rows.length);
  const tables = kept.map(({ title, box, ...table }) => ({ ...oneOfEachRole(table), title, box }));
  if (!page.needed) return { tables, needed: null };

  const wanted = page.needed.tables.flatMap(({ table, columns }) => {
    const index = kept.indexOf(page.tables[table - 1]!);
    const names = columns.flatMap((column) => tables[index]?.columns[column - 1]?.name ?? []);
    return names.length ? [{ id: index + 1, columns: [...new Set(names)] }] : [];
  });
  return {
    tables,
    needed: { facts: page.needed.facts.filter(({ value }) => value), tables: wanted, missing: page.needed.missing },
  };
}

function oneOfEachRole(table: Read): Read {
  // Two columns cannot share a special role, or the checks would look in the wrong one.
  const used = new Set<string>();
  for (const column of table.columns) {
    if (used.has(column.role)) column.role = "other";
    else if (column.role !== "other") used.add(column.role);
  }
  return table;
}
