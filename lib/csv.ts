import type { Table } from "./types.ts";

/** Spreadsheets can run cells that start with these characters as formulas. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^[-+]?\d+(\.\d+)?$/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(table: Table): string {
  const lines = [table.columns.map((column) => column.name), ...table.rows.map((row) => row.cells)];
  return lines.map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}
