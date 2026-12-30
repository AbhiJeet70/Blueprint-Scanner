import { splitStar, type Table } from "./types.ts";

/** Spreadsheets can run cells that start with these characters as formulas. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^[-+]?\d+(\.\d+)?$/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** `only` holds the positions of the columns to include. */
export function toCsv(table: Table, only = table.columns.map((_, i) => i)): string {
  const lines = [
    only.map((i) => table.columns[i]!.name),
    ...table.rows.map((row) => only.map((i) => (table.columns[i]!.role === "item" ? splitStar(row.cells[i] ?? "")[1] : (row.cells[i] ?? "")))),
  ];
  return lines.map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}
