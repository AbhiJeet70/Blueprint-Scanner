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
const locations = z.object({
  tables: z.array(z.object({ title: text(120), box: z.tuple([edge, edge, edge, edge]) })).max(40),
});

/** Read where the tables are. Boxes arrive as [top, left, bottom, right]. */
export function parseLocations(reply: string): { title: string; box: Box }[] {
  return locations
    .parse(parseJson(reply))
    .tables.map(({ title, box: [top, left, bottom, right] }) => ({
      title,
      box: { left, top, right, bottom },
    }))
    .filter(({ box }) => box.right - box.left >= 5 && box.bottom - box.top >= 5);
}

const tableReply = z.object({
  columns: z
    .array(z.object({ name: text(120), role: z.enum(ROLES).catch("other") }))
    .min(1)
    .max(MAX_COLUMNS),
  rows: z.array(z.array(text(500)).max(MAX_COLUMNS)).max(MAX_ROWS),
});

/** Turn a reply into a table, or throw. Broken JSON is never repaired by guessing. */
export function parseTable(reply: string): { columns: Column[]; rows: string[][] } {
  const table = tableReply.parse(parseJson(reply));
  // Two columns cannot share a special role, or the checks would look in the wrong one.
  const used = new Set<string>();
  for (const column of table.columns) {
    if (used.has(column.role)) column.role = "other";
    else if (column.role !== "other") used.add(column.role);
  }
  return table;
}
