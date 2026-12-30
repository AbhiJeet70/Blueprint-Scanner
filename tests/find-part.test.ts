import { expect, test } from "vitest";
import { findPart } from "../lib/find-part";
import { loadPassages } from "../lib/pages";
import type { Passage } from "../lib/manuals";

const page = (id: string, manual: string, numbers: string[]): Passage => ({
  id, manual, page: 1, figure: "1", title: "Test", parts: numbers.map((number, i) => [String(i + 1), number, "BOLT", "2"]),
});

test("finds a part whatever its dashes, and never a similar number", () => {
  const pages = [page("a", "data-1", ["MS-100", "MS-100"]), page("b", "data-2", ["MS100"]), page("c", "data-2", ["MS1000"])];
  const found = findPart("ms 100", pages);
  expect(found.total).toBe(2);
  expect(found.trucks.map(({ name, pages: count }) => [name, count])).toEqual([["M998 Humvee", 1], ["M1070 heavy tractor", 1]]);
});

test("an empty or unknown number matches nothing", () => {
  const pages = [page("a", "data-1", ["", "X1"])];
  for (const number of ["", "--", "X2"]) expect(findPart(number, pages)).toEqual({ total: 0, trucks: [], places: [] });
});

test("shows pages from every manual when a part is common", () => {
  const found = findPart("MS35338-46", loadPassages());
  expect(found.total).toBe(81);
  expect(found.places).toHaveLength(12);
  expect(new Set(found.places.map(({ manual }) => manual)).size).toBe(4);
});
