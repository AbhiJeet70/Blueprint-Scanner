/** What a column holds. Parts lists get extra checks; every other column is "other". */
export const ROLES = ["item", "part_number", "description", "quantity", "other"] as const;
export type Role = (typeof ROLES)[number];

/** A region in thousandths of the page, starting at the top left. */
export type Box = { left: number; top: number; right: number; bottom: number };

export type Column = { name: string; role: Role };
/** Row ids are unique across the whole page. */
export type Row = { id: number; cells: string[] };
export type Table = { id: number; title: string; box: Box | null; columns: Column[]; rows: Row[] };

/** A row with nothing but a description is a heading inside the table, not a part. */
export function isHeading(cells: string[], columns: Column[]): boolean {
  return columns.length > 2
    && columns.some(({ role }) => role === "description")
    && columns.every(({ role }, i) => Boolean(cells[i]?.trim()) === (role === "description"));
}
/** How many rows are parts, or data in any other kind of table. */
export const countRows = ({ rows, columns }: Table) => rows.filter(({ cells }) => !isHeading(cells, columns)).length;

/** Some manuals print a star before the item number of a changed row. The star is not part of the number. */
export function splitStar(item: string): [star: string, number: string] {
  const star = item.match(/^\s*\*[\s*]*/)?.[0] ?? "";
  return [star, item.slice(star.length)];
}

/** `column` is a position in the row, or null when the whole row is in doubt. */
export type Issue = { rowId: number; column: number | null; message: string };

/** What the agent decided about a row after looking closer. */
export type Decision =
  | { kind: "changed"; rowId: number; column: number; from: string; to: string; reason: string }
  | { kind: "confirmed"; rowId: number; reason: string }
  | { kind: "ask"; rowId: number; reason: string };

/** The longest request for information, in characters. */
export const MAX_NEED = 200;

/** One value the person asked for, copied from the page. */
export type Fact = { name: string; value: string; box: Box | null };

/** What was found for the person's own request. Columns are named, because a second reading can move them. */
export type Needed = {
  facts: Fact[];
  tables: { id: number; columns: string[] }[];
  missing: string;
};

export type Step = { title: string; detail?: string; crop?: string };

export type Result = {
  tables: Table[];
  issues: Issue[];
  decisions: Decision[];
  requests: number;
  /** Null when nothing was asked for, or when the request could not be answered. */
  needed?: Needed | null;
};

export type StreamEvent =
  | { type: "step"; step: Step }
  | { type: "result"; result: Result }
  /** `refund`: the AI service failed, so this should not count as one of the visitor's scans. */
  | { type: "error"; message: string; refund?: boolean };

/** Why a row still needs a person, or null if it does not. */
export function doubtOf(row: Row, result: Pick<Result, "decisions" | "issues">, approved: Set<number>): string | null {
  if (approved.has(row.id)) return null;
  const last = (kind: Decision["kind"]) => result.decisions.findLast((d) => d.kind === kind && d.rowId === row.id);
  const ask = last("ask");
  if (ask?.kind === "ask") return ask.reason;
  const change = last("changed");
  if (change?.kind === "changed")
    return `The AI changed “${change.from || "blank"}” to “${change.to || "blank"}”. ${change.reason}`;
  if (last("confirmed")) return null;
  const issues = result.issues.filter((issue) => issue.rowId === row.id);
  return issues.length ? issues.map((issue) => issue.message).join(" ") : null;
}

/** A copy of the tables with one cell changed. */
export const withCell = (tables: Table[], rowId: number, column: number, value: string): Table[] =>
  tables.map((table) => ({
    ...table,
    rows: table.rows.map((row) =>
      row.id === rowId ? { ...row, cells: table.columns.map((_, i) => (i === column ? value : (row.cells[i] ?? ""))) } : row,
    ),
  }));
