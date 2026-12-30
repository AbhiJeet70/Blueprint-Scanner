import { AIMessage, type BaseMessage } from "@langchain/core/messages";
import sharp from "sharp";
import { beforeAll, expect, test } from "vitest";
import { MAX_TURNS } from "../lib/graph.ts";
import { cropImage, prepareImage } from "../lib/image.ts";
import type { Models } from "../lib/model.ts";
import { run } from "../lib/run.ts";
import type { Result, StreamEvent } from "../lib/types.ts";

let image: Buffer;
beforeAll(async () => {
  image = await sharp({ create: { width: 400, height: 600, channels: 3, background: "#fff" } }).jpeg().toBuffer();
});

const COLUMNS = [
  { name: "ITEM", role: "item" },
  { name: "PART NO", role: "part_number" },
  { name: "QTY", role: "quantity" },
];
const good = ["1", "23100", "1"];
const bad = ["2", "231O5", "1"];
const json = (value: unknown) => new AIMessage(JSON.stringify(value));
const place = (title: string) => ({ title, box: [0, 0, 500, 500] });
const call = (name: string, args: object, id = name) => ({ name, args: args as Record<string, unknown>, id });
const zoom = call("zoom", { left: 0, top: 0, right: 500, bottom: 200 });
const turn = (...tool_calls: ReturnType<typeof call>[]) => new AIMessage({ content: "", tool_calls });

/** Stand-in models: the first read finds tables, later reads return them in order. */
function fake(tables: (string[][] | Error | string)[], turns: (AIMessage | Error)[]) {
  const seen: BaseMessage[][] = [];
  const replies = [
    json({ tables: tables.map((_, i) => place(`T${i + 1}`)) }),
    ...tables.map((rows) =>
      rows instanceof Error ? rows : typeof rows === "string" ? new AIMessage(rows) : json({ columns: COLUMNS, rows }),
    ),
  ];
  const models: Models = {
    read: async () => {
      const reply = replies.shift()!;
      if (reply instanceof Error) throw reply;
      return reply;
    },
    think: async (messages) => {
      seen.push(messages);
      const reply = turns.shift() ?? new AIMessage("done");
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
  return { models, seen };
}
async function collect(models: Models) {
  const events: StreamEvent[] = [];
  for await (const event of run(image, models)) events.push(event);
  const last = events.at(-1)!;
  return { events, result: last.type === "result" ? last.result : (null as unknown as Result) };
}
const limit = () =>
  Object.assign(new Error("secret detail"), { status: 429, error: { metadata: { limit_source: "free" } } });
const busy = () => Object.assign(new Error("secret detail"), { status: 429 });

test("a clean page uses two requests and never wakes the agent", async () => {
  const { models, seen } = fake([[good]], []);
  const { result } = await collect(models);
  expect(result).toMatchObject({ requests: 2, issues: [], decisions: [] });
  expect(seen).toHaveLength(0);
});

test("several tables are read, with row ids that never clash", async () => {
  const { result } = await collect(fake([[good], [good, ["2", "A-2", "3"]]], []).models);
  expect(result.tables.map((table) => table.rows.map((row) => row.id))).toEqual([[1], [2, 3]]);
  expect(result.requests).toBe(3);
});

test("a page without tables ends early with an empty result", async () => {
  const { events, result } = await collect(fake([], []).models);
  expect(result.tables).toEqual([]);
  expect(JSON.stringify(events[0])).toContain("Found no tables");
});

test("one unreadable table does not cost the others", async () => {
  const { events, result } = await collect(fake(['{"columns":[', [good]], []).models);
  expect(result.tables).toHaveLength(1);
  expect(JSON.stringify(events)).toContain("Could not read “T1”");
});

test("the agent zooms, sees the crop, then fixes the cell", async () => {
  const fix = call("fix_cell", { row_id: 2, column_number: 2, value: "23105", reason: "It is a zero." });
  const { models, seen } = fake([[good, bad]], [turn(zoom), turn(fix)]);
  const { result } = await collect(models);
  expect(result.tables[0]!.rows[1]!.cells[1]).toBe("23105");
  expect(result.issues).toEqual([]);
  expect(result.decisions).toEqual([
    { kind: "changed", rowId: 2, column: 1, from: "231O5", to: "23105", reason: "It is a zero." },
  ]);
  expect(result.requests).toBe(4);
  expect(JSON.stringify(seen[1]!.at(-1)!.content)).toContain("data:image/jpeg;base64,");
});

test("changes are refused before looking, on unflagged rows and in missing columns", async () => {
  const fix = (row_id: number, column_number: number) =>
    call("fix_cell", { row_id, column_number, value: "X", reason: "guess" }, `${row_id}-${column_number}`);
  const { models } = fake([[good, bad]], [turn(zoom, fix(2, 2)), turn(fix(1, 2), fix(2, 9))]);
  const { result } = await collect(models);
  expect(result.tables[0]!.rows.map((row) => row.cells)).toEqual([good, bad]);
  expect(result.decisions).toEqual([]);
});

test("bad tool calls are survived and the agent stops at its limit", async () => {
  const junk = turn(call("delete_everything", {}), call("zoom", { left: 9, top: 0, right: 1, bottom: 5 }, "z"));
  const { models, seen } = fake([[bad]], Array.from({ length: 9 }, () => junk));
  const { result } = await collect(models);
  expect(seen).toHaveLength(MAX_TURNS);
  expect(result.tables[0]!.rows[0]!.cells).toEqual(bad);
  expect(result.issues.length).toBeGreaterThan(0);
});

test("asking a person leaves the value alone and ends the work", async () => {
  const { models, seen } = fake([[good, bad]], [turn(call("ask_person", { row_id: 2, question: "O or 0?" }))]);
  const { result } = await collect(models);
  expect(result.decisions).toEqual([{ kind: "ask", rowId: 2, reason: "O or 0?" }]);
  expect(seen).toHaveLength(1);
});

test("tables survive when the free limit runs out halfway", async () => {
  const { events, result } = await collect(fake([[good, bad]], [limit()]).models);
  expect(result.tables[0]!.rows).toHaveLength(2);
  expect(JSON.stringify(events)).toContain("free AI limit");
  expect(JSON.stringify(events)).not.toContain("secret detail");
});

test("failures before any table are reported, not repaired", async () => {
  const last = async (models: Models) => (await collect(models)).events.at(-1);
  expect(await last(fake(['{"columns":['], []).models)).toEqual({
    type: "error", message: "The AI's reply was not a usable table. Please try again.",
  });
  expect(JSON.stringify(await last(fake([limit()], []).models))).toContain("free AI limit");
  expect(JSON.stringify(await last(fake([busy()], []).models))).toContain("models are busy");
});

test("images are checked, and crops stay inside the page", async () => {
  await expect(prepareImage(Buffer.from("<svg/>"))).rejects.toThrow("could not be read");
  await expect(prepareImage(Buffer.alloc(0))).rejects.toThrow("smaller than 4 MB");
  for (const box of [
    { left: 0, top: 0, right: 1000, bottom: 1000 },
    { left: 999, top: 999, right: 1000, bottom: 1000 },
  ])
    expect((await sharp(await cropImage(image, box)).metadata()).width).toBeGreaterThan(0);
});
