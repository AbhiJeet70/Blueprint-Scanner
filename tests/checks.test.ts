import { describe, expect, test } from "vitest";
import { differsFromTable, checkTable } from "../lib/checks.ts";
import { toCsv } from "../lib/csv.ts";
import { parseLocations, parseTable } from "../lib/parse.ts";
import practice from "./fixtures/practice-tables.json";
import saved from "./fixtures/pump-parts.json";
import { countRows, splitStar, type Role, type Table } from "../lib/types.ts";

const table = (roles: Role[], rows: string[][]): Table => ({
  id: 1, title: "T", box: null,
  columns: roles.map((role, i) => ({ name: `C${i + 1}`, role })),
  rows: rows.map((cells, i) => ({ id: i + 1, cells })),
});
const PARTS: Role[] = ["item", "part_number", "description", "quantity"];
const parts = (...rows: string[][]) => table(PARTS, rows);
const flags = (t: Table) => checkTable(t).map((i) => `${i.rowId}:${i.column}`);

describe("parts lists", () => {
  test("accepts ordinary rows, letter quantities, shared items and lists that count down", () => {
    expect(flags(parts(["1", "MS16624", "RING", "2"], ["1", "MS16625", "RING", "V"], ["2", "9", "PIN", "0.5"]))).toEqual([]);
    expect(flags(parts(["2", "A-2", "PIN", "1"], ["1", "A-1", "PIN", "1"]))).toEqual([]);
  });
  test.each([
    ["blank part number", ["1", "", "PIN", "1"], "1:1"],
    ["stock number", ["1", "5315011880765", "PIN", "1"], "1:1"],
    ["letter between digits", ["1", "231O0", "PIN", "1"], "1:1"],
    ["blank quantity", ["1", "A-1", "PIN", ""], "1:3"],
    ["odd quantity", ["1", "A-1", "PIN", "l"], "1:3"],
    ["blank item", ["", "A-1", "PIN", "1"], "1:0"],
    ["short row", ["1", "A-1", "PIN"], "1:null"],
  ])("flags a %s", (_, row, expected) => {
    expect(flags(parts(row))).toContain(expected);
  });
  test("flags gaps and repeated rows", () => {
    expect(flags(parts(["1", "A-1", "PIN", "1"], ["5", "A-5", "PIN", "1"]))).toEqual(["2:0"]);
    expect(flags(parts(["1", "A-1", "PIN", "1"], ["1", "A-1", "PIN", "1"]))).toEqual(["2:null"]);
  });
});

test("other tables are checked by the pattern of each column", () => {
  const rows = Array.from({ length: 8 }, (_, i) => [`W${i}`, String(200 + i), ""]);
  expect(flags(table(["other", "other", "other"], rows))).toEqual([]);
  rows[3] = ["W3", "2O3", ""];
  rows[5] = ["", "205", ""];
  expect(flags(table(["other", "other", "other"], rows)).sort()).toEqual(["4:1", "6:0"]);
});

test("the practice drawing's correct answers raise only its one blank quantity", () => {
  expect((practice as Table[]).map(flags)).toEqual([[], [], ["13:3"]]);
});

test("the saved sample is a complete table", () => {
  expect(saved[0]!.rows).toHaveLength(44);
  expect(flags(saved[0] as Table)).toEqual([]);
});

describe("parsing", () => {
  test("reads tables, fences and numbers, and allows a special role once", () => {
    const reply = { columns: [{ name: "Qty", role: "quantity" }, { name: "Spare", role: "quantity" }, { name: 3, role: "odd" }], rows: [[1, null, " x "]] };
    const expected = {
      columns: [{ name: "Qty", role: "quantity" }, { name: "Spare", role: "other" }, { name: "3", role: "other" }],
      rows: [["1", "", "x"]],
    };
    expect(parseTable(JSON.stringify(reply))).toEqual(expected);
    expect(parseTable("```json\n" + JSON.stringify(reply) + "\n```")).toEqual(expected);
  });
  test.each(['{"columns":[', "Here it is: {}", '{"rows":[]}', '{"columns":[],"rows":[]}', "null"])("rejects %s", (text) => {
    expect(() => parseTable(text)).toThrow();
  });
  test("reads locations and drops empty boxes", () => {
    const tables = [{ title: "BOM", box: [600, 500, 900, 990] }, { title: "none", box: [5, 5, 5, 5] }];
    expect(parseLocations(JSON.stringify({ tables }))).toEqual([{ title: "BOM", box: { top: 600, left: 500, bottom: 900, right: 990 } }]);
    expect(() => parseLocations('{"tables":[{"title":"x","box":[0,0,2000,10]}]}')).toThrow();
  });
});

test("toCsv quotes values and disarms formulas but keeps numbers", () => {
  const t = table(["other", "other", "other"], [["=1+1", 'BOLT, "HEX"', "-5"]]);
  expect(toCsv(t)).toBe('C1,C2,C3\r\n\'=1+1,"BOLT, ""HEX""",-5\r\n');
});

test("headings inside a table and starred item numbers are not flagged", () => {
  const columns = (["item", "part_number", "description", "quantity"] as const).map((role) => ({ name: role, role }));
  const rows = [["", "", "GROUP 0100 ENGINE", ""], ["6", "A-6", "NUT", "1"], ["* 7", "A-7", "PIN", "2"], ["8", "A-8", "CAP", "1"], ["9", "", "BOLT", ""]];
  const flags = checkTable({ id: 1, title: "", box: null, columns, rows: rows.map((cells, i) => ({ id: i + 1, cells })) });
  expect([...new Set(flags.map((flag) => flag.rowId))]).toEqual([5]);
});

test("a value copied from a table is compared with that table", () => {
  const box = { left: 0, top: 0, right: 500, bottom: 500 };
  const table = { id: 1, title: "", box, columns: [{ name: "PART", role: "part_number" as const }], rows: [{ id: 1, cells: ["BX-44 10"] }] };
  const fact = (value: string, left: number) => ({ name: "", value, box: { left, top: 10, right: left + 20, bottom: 20 } });
  expect(differsFromTable(fact("bx-4410", 10), [table])).toBe(false);
  expect(differsFromTable(fact("BX-4418", 10), [table])).toBe(true);
  expect(differsFromTable(fact("BX-4418", 800), [table])).toBe(false);
});

test("headings are not counted, and a star is kept apart from the item number", () => {
  const table: Table = {
    id: 1, title: "", box: null,
    columns: [{ name: "Item", role: "item" }, { name: "Part", role: "part_number" }, { name: "Description", role: "description" }],
    rows: [["", "", "GROUP 0601"], ["* 7", "A-1", "PIN"], ["8", "", ""]].map((cells, i) => ({ id: i + 1, cells })),
  };
  expect(countRows(table)).toBe(2);
  expect(splitStar("* 7")).toEqual(["* ", "7"]);
  expect(splitStar("7")).toEqual(["", "7"]);
  expect(toCsv(table)).toContain("\r\n7,A-1,PIN\r\n");
});
