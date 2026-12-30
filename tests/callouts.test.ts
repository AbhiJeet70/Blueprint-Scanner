import { expect, test } from "vitest";
import { itemOf, SAMPLE_CALLOUTS } from "../lib/callouts";
import saved from "../lib/saved-engine-mounts.json";
import type { Table } from "../lib/types";

const table = saved.tables[0] as Table;

test("every row of the saved example has a number on its drawing, and every number has a row", () => {
  const items = new Set(table.rows.map((row) => itemOf(row, table)));
  expect([...items].sort()).toEqual(Object.keys(SAMPLE_CALLOUTS["engine-mounts"]).sort());
});

test("the marks are small and stay on the drawing side of the page", () => {
  for (const callouts of Object.values(SAMPLE_CALLOUTS))
    for (const { left, top, right, bottom } of Object.values(callouts).flat()) {
      expect(right - left).toBeGreaterThan(0);
      expect(right - left).toBeLessThan(12);
      expect(bottom - top).toBeLessThan(20);
      expect(right).toBeLessThan(500);
    }
});

test("reads an item number after a star, and finds none without an item column", () => {
  const row = { id: 1, cells: ["* 7"] };
  const one = { ...table, columns: [{ name: "ITEM", role: "item" as const }] };
  expect(itemOf(row, one)).toBe("7");
  expect(itemOf(row, { ...one, columns: [{ name: "ITEM", role: "other" as const }] })).toBe("");
});
