import type { Fact, Issue, Table } from "./types.ts";

/** Quantities that parts lists print as letters: V = varies, AR = as required. */
const LETTER_QUANTITIES = new Set(["V", "AR", "A/R"]);
const isNumber = (text: string) => /^[-+]?[$€£]?\d[\d,]*(\.\d+)?%?$/.test(text);

/**
 * Plain rules that find rows worth a second look. They never change a value,
 * and a row with no issue is not proven correct: a wrong but normal-looking
 * value passes every rule here.
 */
export function checkTable(table: Table): Issue[] {
  const issues: Issue[] = [];
  const { columns, rows } = table;
  const position = (role: string) => columns.findIndex((column) => column.role === role);
  const item = position("item");
  const part = position("part_number");

  // A row with nothing but a description is a heading inside the table, not a part.
  const isHeading = columns.map(({ role }) => role).includes("description") && columns.length > 2
    ? (cells: string[]) => cells.every((cell, i) => Boolean(cell.trim()) === (columns[i]?.role === "description"))
    : () => false;

  for (const row of rows)
    if (row.cells.length !== columns.length)
      issues.push({
        rowId: row.id,
        column: null,
        message: `This row has ${row.cells.length} cells, but the table has ${columns.length} columns.`,
      });

  columns.forEach((column, index) => {
    const values = rows.map((row) => (row.cells[index] ?? "").trim());
    const filled = values.filter(Boolean);
    const numbers = filled.filter(isNumber).length;
    const mostlyFilled = rows.length >= 6 && filled.length / rows.length >= 0.85;
    const mostlyNumbers = filled.length >= 6 && numbers / filled.length >= 0.85;

    rows.forEach((row, r) => {
      if (isHeading(row.cells)) return;
      const value = values[r]!;
      const add = (message: string) => issues.push({ rowId: row.id, column: index, message });

      if (column.role === "part_number") {
        if (!value) add("No part number was read.");
        else if (/^\d{4}-?\d{2}-?\d{3}-?\d{4}$/.test(value))
          add("This looks like a stock number (NSN), not a part number.");
        else if (/\d[OI]\d/.test(value))
          add("This may mix up a letter and a digit, such as O and 0.");
      } else if (column.role === "quantity") {
        if (!value) add("No quantity was read.");
        else if (!/^\d[\d,]*(\.\d+)?$/.test(value) && !LETTER_QUANTITIES.has(value.toUpperCase()))
          add("This quantity is not a number.");
      } else if (column.role === "other") {
        if (!value && mostlyFilled) add("This cell is blank, but the rest of the column is mostly filled.");
        else if (value && mostlyNumbers && !isNumber(value))
          add("The rest of this column is mostly numbers.");
      }
    });
  });

  if (item >= 0) {
    let previous: number | null = null;
    for (const row of rows) {
      if (isHeading(row.cells)) continue;
      // Some manuals put a star before the number of a changed row.
      const text = (row.cells[item] ?? "").replace(/^[\s*]+/, "").trim();
      const add = (message: string) => issues.push({ rowId: row.id, column: item, message });
      const value: number = /^\d+/.test(text) ? Number.parseInt(text, 10) : Number.NaN;
      if (!text) add("No item number was read.");
      if (Number.isNaN(value)) continue;
      // Lists may count down, as they often do above a title block.
      if (previous !== null && Math.abs(value - previous) > 1)
        add(`Items between ${previous} and ${value} may be missing.`);
      previous = value;
    }
  }

  if (part >= 0) {
    const seen = new Set<string>();
    for (const row of rows) {
      const key = JSON.stringify(row.cells);
      if (row.cells[part]?.trim() && seen.has(key))
        issues.push({ rowId: row.id, column: null, message: "This row appears twice." });
      seen.add(key);
    }
  }
  return issues;
}

export const checkTables = (tables: Table[]) => tables.flatMap(checkTable);

/** Does a value that was copied from inside a table differ from the table as it was read? */
export function differsFromTable({ value, box }: Fact, tables: Table[]): boolean {
  if (!box) return false;
  const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  const table = tables.find((t) => t.box && x > t.box.left && x < t.box.right && y > t.box.top && y < t.box.bottom);
  const tidy = (text: string) => text.toUpperCase().replace(/\s+/g, "");
  return Boolean(table) && !table!.rows.some(({ cells }) => tidy(cells.join("")).includes(tidy(value)));
}
