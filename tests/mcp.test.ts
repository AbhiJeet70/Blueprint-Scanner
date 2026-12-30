import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler } from "mcp-handler";
import { afterEach, expect, test, vi } from "vitest";
import { DAILY, memoryCounter, useOne } from "../lib/limit.ts";
import type { Passage } from "../lib/manuals.ts";
import { addTools, type Sources } from "../lib/mcp.ts";

const PAGE: Passage = {
  id: "a", manual: "data-1", page: 25, figure: "7", title: "ALTERNATOR MOUNTING",
  parts: [["1", "MS35692-69", "NUT, SLOTTED", "2"], ["2", "B-20", "BOLT", ""]],
};
const search = vi.fn(async () => ({ passages: [PAGE], exact: [] as string[], total: 1 }));

/** A real MCP client that talks to the tools over HTTP messages, without a network. */
async function connect(change: Partial<Sources> = {}) {
  const sources: Sources = { passages: () => [PAGE], search: () => search, spend: async () => null, ...change };
  const handler = createMcpHandler((server) => addTools(server, sources));
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://app.test/api/mcp"), {
      fetch: (url, init) => handler(new Request(url, init)),
    }),
  );
  return async (name: string, input: Record<string, unknown>) => {
    const { content, structuredContent, isError } = await client.callTool({ name, arguments: input });
    const [first] = content;
    return { data: structuredContent as any, text: first?.type === "text" ? first.text : "", isError: Boolean(isError), client };
  };
}
afterEach(() => vi.clearAllMocks());

test("offers three tools, and all of them only read", async () => {
  const { client } = await (await connect())("find_part", { part_number: "x" });
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name).sort()).toEqual(["check_parts_list", "find_part", "search_manuals"]);
  expect(tools.every(({ annotations }) => annotations?.readOnlyHint && !annotations.destructiveHint)).toBe(true);
});

test("finds an exact part number with its page, and never a similar one", async () => {
  const call = await connect();
  const { data, text } = await call("find_part", { part_number: "ms35692 69" });
  expect(data.pages).toEqual([expect.objectContaining({ truck: "M998 Humvee", manual: "TM 9-2320-280-24P", pdfPage: 25, quantity: "2" })]);
  expect(JSON.parse(text)).toEqual(data);
  expect((await call("find_part", { part_number: "MS35692-68" })).data.pages_found).toBe(0);
  expect((await call("find_part", { part_number: "B20" })).data.pages[0].quantity).toBe("not given");
});

test("searches one truck and returns whole parts lists", async () => {
  const { data } = await (await connect())("search_manuals", { question: "alternator bolts", truck: "M998 Humvee" });
  expect(search).toHaveBeenCalledWith("alternator bolts", "data-1", 3);
  expect(data.pages[0].parts).toHaveLength(2);
});

test("refuses unknown trucks, long text and too many pages before searching", async () => {
  const spend = vi.fn(async () => null);
  const call = await connect({ spend });
  for (const input of [{ question: "bolts", truck: "' OR 1=1" }, { question: "x".repeat(301) }, { question: "bolts", pages: 50 }])
    expect((await call("search_manuals", input).catch(() => ({ isError: true }))).isError).toBe(true);
  expect(spend).not.toHaveBeenCalled();
  expect(search).not.toHaveBeenCalled();
});

test("stops at the daily limit, but part numbers can still be found", async () => {
  const counter = memoryCounter();
  const request = new Request("https://example.com", { headers: { "x-vercel-forwarded-for": "203.0.113.5" } });
  const call = await connect({ spend: async () => (await useOne(request, "search", counter)).refused });
  for (let i = 0; i < DAILY.search; i++) expect((await call("search_manuals", { question: "bolts" })).isError).toBe(false);
  const last = await call("search_manuals", { question: "bolts" });
  expect(last.isError).toBe(true);
  expect(last.text).toContain("free searches");
  expect(search).toHaveBeenCalledTimes(DAILY.search);
  expect((await call("find_part", { part_number: "B-20" })).data.pages_found).toBe(1);
});

test("a failed search does not reveal why", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const call = await connect({ search: () => async () => Promise.reject(new Error("token abc123")) });
  const { isError, text } = await call("search_manuals", { question: "bolts" });
  expect(isError).toBe(true);
  expect(text).not.toContain("abc123");
});

test("flags doubtful rows by row number and column name", async () => {
  const { data } = await (await connect())("check_parts_list", {
    columns: [{ name: "ITEM", role: "item" }, { name: "PART NO.", role: "part_number" }, { name: "NAME", role: "description" }, { name: "QTY", role: "quantity" }],
    rows: [["", "", "GROUP 06", ""], ["1", "A-1", "PIN", "2"], ["4", "1O2", "NUT", ""]],
  });
  expect(data.parts).toBe(2);
  expect(data.rows_flagged).toBe(1);
  expect(data.flags.map(({ row, column }: { row: number; column: string }) => `${row} ${column}`).sort()).toEqual(["3 ITEM", "3 PART NO.", "3 QTY"]);
});
