/**
 * How often do the simple checks raise a flag on rows from the public answer key?
 * Usage: node scripts/measure-checks.ts path/to/ground_truth.csv
 * The CSV needs the columns filename, item_no, part_no, description, uoc and quantity.
 */
import { readFileSync } from "node:fs";
import { checkTable } from "../lib/checks.ts";
import type { Column, Row } from "../lib/types.ts";

function parseCsv(text: string): string[][] {
  const lines: string[][] = [[]];
  let value = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { value += '"'; i++; }
      else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\n") {
      lines.at(-1)!.push(value.replace(/\r$/, ""));
      value = "";
      if (c === "\n") lines.push([]);
    } else value += c;
  }
  return lines.filter((line) => line.length > 1);
}

const COLUMNS: Column[] = [
  { name: "item_no", role: "item" },
  { name: "part_no", role: "part_number" },
  { name: "description", role: "description" },
  { name: "uoc", role: "other" },
  { name: "quantity", role: "quantity" },
];
const [header, ...lines] = parseCsv(readFileSync(process.argv[2]!, "utf8"));
const tables = new Map<string, Row[]>();
for (const line of lines) {
  const entry = Object.fromEntries(header!.map((name, i) => [name, line[i] ?? ""])) as Record<string, string>;
  const rows = tables.get(entry.filename!) ?? [];
  rows.push({ id: rows.length + 1, cells: COLUMNS.map(({ name }) => entry[name]!) });
  tables.set(entry.filename!, rows);
}
let rows = 0, flagged = 0, tablesFlagged = 0;
const messages = new Map<string, number>();
for (const table of tables.values()) {
  const issues = checkTable({ id: 1, title: "", box: null, columns: COLUMNS, rows: table });
  rows += table.length;
  flagged += new Set(issues.map((issue) => issue.rowId)).size;
  tablesFlagged += Number(issues.length > 0);
  for (const { message } of issues) {
    const kind = message.replace(/\d+/g, "N");
    messages.set(kind, (messages.get(kind) ?? 0) + 1);
  }
}
console.log({ tables: tables.size, rows, flagged, tablesFlagged });
console.table([...messages].sort((a, b) => b[1] - a[1]));
