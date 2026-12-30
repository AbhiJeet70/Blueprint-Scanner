import { expect, test } from "vitest";
import { beforeAgent, pair, score, type Values } from "../lib/score.ts";
import type { Decision, Table } from "../lib/types.ts";

const table = (rows: string[][]): Table => ({
  id: 1, title: "", box: null,
  columns: [
    { name: "Item", role: "item" }, { name: "Part", role: "part_number" },
    { name: "Description", role: "description" }, { name: "Qty", role: "quantity" },
  ],
  rows: rows.map((cells, i) => ({ id: i + 1, cells })),
});
const change = (rowId: number, column: number, from: string, to: string): Decision => ({ kind: "changed", rowId, column, from, to, reason: "" });
const truth: Values[] = [["1", "A-1", "2"], ["2", "B-20", "1"], ["3", "C-3", "4"]];

test("undoes the agent's changes, newest first", () => {
  const tables = [table([["1", "C", "", ""]])];
  expect(beforeAgent({ tables, decisions: [change(1, 1, "A", "B"), change(1, 1, "B", "C")] })[0]!.rows[0]!.cells[1]).toBe("A");
  expect(tables[0]!.rows[0]!.cells[1]).toBe("C");
});

test("counts what the agent fixed, broke and left", () => {
  const tables = [table([["1", "A-1", "PIN", "9"], ["2", "B-20", "NUT", "1"], ["3", "X", "CAP", "4"]])];
  const decisions = [change(1, 3, "2", "9"), change(2, 1, "B-2O", "B-20"), change(3, 1, "Y", "X"), change(3, 2, "CUP", "CAP")];
  expect(score({ tables, decisions }, truth)).toMatchObject({
    rows: 3, rightBefore: 1, rightAfter: 1, fixed: 1, broken: 1, stillWrong: 1, notScored: 1, missing: 0, extra: 0, wrong: 2,
  });
});

test("a missed or extra row does not shift the rows after it", () => {
  expect(pair(truth, [truth[0]!, truth[2]!])).toEqual([0, null, 1]);
  expect(pair(truth, [truth[0]!, ["", "NOISE", ""], truth[1]!, truth[2]!])).toEqual([0, 2, 3]);
  expect(score({ tables: [table([["1", "A-1", "", "2"], ["3", "C-3", "", "4"]])], decisions: [] }, truth)).toMatchObject({
    rightBefore: 2, missing: 1, extra: 0,
  });
});

test("a star that marks a changed row is ignored", () => {
  expect(score({ tables: [table([["* 1", "A-1", "", "2"]])], decisions: [] }, [truth[0]!])).toMatchObject({ rightBefore: 1 });
});

test("tables without part numbers are not scored as parts", () => {
  const wires = { ...table([["1", "A-1", "", "2"]]), columns: Array.from({ length: 4 }, () => ({ name: "", role: "other" as const })) };
  expect(score({ tables: [wires], decisions: [] }, truth)).toMatchObject({ missing: 3, rightBefore: 0 });
});
