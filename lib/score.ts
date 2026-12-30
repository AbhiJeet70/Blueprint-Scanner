import { checkTable } from "./checks.ts";
import { type Decision, isHeading, type Result, type Table } from "./types.ts";

/** Item number, part number and quantity: the three values that are scored. */
export type Values = [item: string, part: string, quantity: string];
const ROLES = ["item", "part_number", "quantity"] as const;

// A star before a value marks a changed row in the manuals. It is not part of the value.
const tidy = (value: string) => value.toUpperCase().replace(/\s+/g, "").replace(/^\*+|\.+$/g, "");
const same = (a: string, b: string) => tidy(a) === tidy(b);
const allRight = (a: Values, b: Values) => a.every((value, i) => same(value, b[i]!));

/** The tables as they were first read. The agent records each change, so its changes can be undone. */
export function beforeAgent({ tables, decisions }: Pick<Result, "tables" | "decisions">): Table[] {
  const copy = structuredClone(tables);
  const rows = new Map(copy.flatMap((table) => table.rows).map((row) => [row.id, row]));
  for (const change of decisions.toReversed()) if (change.kind === "changed") rows.get(change.rowId)!.cells[change.column] = change.from;
  return copy;
}

type ReadRow = { id: number; values: Values };
export function partRows(tables: Table[]): ReadRow[] {
  return tables.flatMap((table) => {
    const at = ROLES.map((role) => table.columns.findIndex((column) => column.role === role));
    if (at[1] === -1) return []; // Not a parts list.
    return table.rows.filter(({ cells }) => !isHeading(cells, table.columns)).map(({ id, cells }) => ({ id, values: at.map((i) => cells[i] ?? "") as Values }));
  });
}

/** Pair rows in page order so that as many values as possible agree. A row without a partner gets null. */
export function pair(truth: Values[], read: Values[]): (number | null)[] {
  const gain = (a: Values, b: Values) => {
    const [item, part, quantity] = a.map((value, i) => same(value, b[i]!));
    // Rows with neither value in common are not the same row.
    return item || part ? (part ? 4 : 0) + (item ? 2 : 0) + (quantity ? 1 : 0) : -1;
  };
  const best = Array.from({ length: truth.length + 1 }, () => new Array<number>(read.length + 1).fill(0));
  for (let i = truth.length - 1; i >= 0; i--)
    for (let j = read.length - 1; j >= 0; j--)
      best[i]![j] = Math.max(best[i + 1]![j]!, best[i]![j + 1]!, best[i + 1]![j + 1]! + gain(truth[i]!, read[j]!));
  const pairs: (number | null)[] = [];
  for (let i = 0, j = 0; i < truth.length; ) {
    if (j < read.length && gain(truth[i]!, read[j]!) > 0 && best[i]![j] === best[i + 1]![j + 1]! + gain(truth[i]!, read[j]!)) {
      pairs.push(j++);
      i++;
    } else if (j < read.length && best[i]![j] === best[i]![j + 1]) j++;
    else {
      pairs.push(null);
      i++;
    }
  }
  return pairs;
}

export type Score = {
  rows: number;
  rightBefore: number;
  rightAfter: number;
  /** Scored values that the agent changed. */
  fixed: number;
  broken: number;
  stillWrong: number;
  /** Changes in columns or rows that the answer key cannot judge. */
  notScored: number;
  /** Rows that were read but are not in the answer key. */
  extra: number;
  missing: number;
  /** Rows read wrongly at first, and how many of those the checks flagged. */
  wrong: number;
  wrongFlagged: number;
  flagged: number;
};

export function score(result: Pick<Result, "tables" | "decisions">, truth: Values[]): Score {
  const first = beforeAgent(result);
  const before = partRows(first);
  const after = new Map(partRows(result.tables).map((row) => [row.id, row.values]));
  // The pairs come from the first reading and are used for both, so that only the agent can change the score.
  const pairs = pair(truth, before.map((row) => row.values));
  const flags = new Set(first.flatMap(checkTable).map((issue) => issue.rowId));
  const total: Score = {
    rows: truth.length, rightBefore: 0, rightAfter: 0, fixed: 0, broken: 0, stillWrong: 0, notScored: 0,
    extra: before.length - pairs.filter((j) => j !== null).length,
    missing: pairs.filter((j) => j === null).length,
    wrong: 0, wrongFlagged: 0, flagged: before.filter((row) => flags.has(row.id)).length,
  };
  let judged = 0;
  truth.forEach((want, i) => {
    const j = pairs[i];
    if (j == null) return;
    const { id, values } = before[j]!;
    const now = after.get(id)!;
    if (allRight(want, values)) total.rightBefore++;
    else {
      total.wrong++;
      if (flags.has(id)) total.wrongFlagged++;
    }
    if (allRight(want, now)) total.rightAfter++;
    want.forEach((value, k) => {
      if (same(values[k]!, now[k]!)) return;
      judged++;
      if (same(value, now[k]!)) total.fixed++;
      else if (same(value, values[k]!)) total.broken++;
      else total.stillWrong++;
    });
  });
  const changed = new Set(
    result.decisions
      .filter((decision): decision is Extract<Decision, { kind: "changed" }> => decision.kind === "changed")
      .map(({ rowId, column }) => `${rowId}:${column}`),
  );
  total.notScored = Math.max(0, changed.size - judged);
  return total;
}

export function add(scores: Score[]): Score {
  const total = { ...score({ tables: [], decisions: [] }, []) };
  for (const one of scores) for (const key of Object.keys(total) as (keyof Score)[]) total[key] += one[key];
  return total;
}
