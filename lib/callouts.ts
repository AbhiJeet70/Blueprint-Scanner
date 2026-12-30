import marks from "./callouts.json" with { type: "json" };
import { type Box, type Row, splitStar, type Table } from "./types.ts";

/** Where each item number is printed on a drawing. A number can be printed more than once. */
export type Callouts = Record<string, Box[]>;

/** The two sample drawings. Every mark was checked by eye. */
export const SAMPLE_CALLOUTS: { [name in keyof typeof marks]: Callouts } = marks;

/** A row's item number, without the star that some manuals print before a changed row. */
export function itemOf(row: Row, table: Table): string {
  const column = table.columns.findIndex(({ role }) => role === "item");
  return splitStar(row.cells[column] ?? "")[1].trim();
}
