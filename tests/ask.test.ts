import { AIMessage } from "@langchain/core/messages";
import { expect, test } from "vitest";
import { ask, strayNumbers, type AskEvent } from "../lib/ask.ts";
import type { Passage } from "../lib/manuals.ts";
import { createSearch, merge, partNumbers } from "../lib/search.ts";
import type { VectorStore } from "../lib/store.ts";

const page = (id: string, manual: string, title: string, parts: Passage["parts"]): Passage => ({
  id, manual, page: 7, figure: "1", title, parts,
});
const pages = [
  page("a", "data-1", "Oil Filter", [["1", "8927593", "SCREW,CAP", "2"], ["2", "MS35338-8", "WASHER,LOCK", ""]]),
  page("b", "data-2", "Water Pump", [["1", "5104413", "PUMP,WATER", "1"], ["2", "MS35338-8", "WASHER,LOCK", "6"]]),
];
const calls: string[] = [];
const store: VectorStore = {
  name: "test",
  nearest: async (kind, _, manual) => {
    calls.push(kind);
    return ["b", "a"].filter((id) => !manual || pages.find((p) => p.id === id)!.manual === manual);
  },
};
const search = createSearch(pages, store, async () => [1]);
const ids = async (question: string, manual: string | null = null) =>
  (await search(question, manual)).passages.map((p) => p.id);

/** Collect events, with a stand-in for the AI that gives these replies in order. */
async function run(question: string, replies: unknown[] | null) {
  const prompts: string[] = [];
  const write = replies && (async (messages: { content: unknown }[]) => {
    prompts.push(String(messages.at(-1)!.content));
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return new AIMessage(typeof reply === "string" ? reply : JSON.stringify(reply));
  });
  const events: AskEvent[] = [];
  for await (const event of ask(question, null, search, write)) events.push(event);
  return { events, prompts };
}

test("finds part numbers, but not sizes or plain words", () => {
  expect(partNumbers("Where is ms35338-8 used? Also 8927593.")).toEqual(["MS35338-8", "8927593"]);
  expect(partNumbers("How many 3/8 bolts does the M1070 need?")).toEqual(["M1070"]);
});

test("a known part number is matched exactly, without the vector search", async () => {
  calls.length = 0;
  expect(await ids("where is ms 35338 8927593")).toEqual(["a"]);
  expect(await ids("MS35338-8")).toEqual(["a", "b"]);
  expect(await ids("MS35338-8", "data-2")).toEqual(["b"]);
  expect(calls).toEqual([]);
  expect(await search("MS35338-8", null, 1)).toMatchObject({ passages: [{ id: "a" }], total: 2 });
});

test("other questions join meaning and words, within the chosen manual", async () => {
  expect(await ids("oil filter")).toEqual(["b", "a"].sort());
  expect(await ids("oil filter", "data-2")).toEqual(["b"]);
  expect(merge([["x", "y"], ["y", "z"]])[0]).toBe("y");
});

test("an answer comes after its sources", async () => {
  const { events, prompts } = await run("water pump number?", [{ found: true, answer: "It is 5104413.", pages: [1] }]);
  expect(events.map((event) => event.type)).toEqual(["sources", "answer"]);
  expect(prompts[0]).toContain("8927593 | SCREW,CAP | 2");
  expect(prompts[0]).toContain("MS35338-8 | WASHER,LOCK | not given");
});

test("a made-up part number is sent back once, then withheld", async () => {
  const bad = { found: true, answer: "It is 9999999.", pages: [1] };
  const fixed = await run("water pump number?", [bad, { found: true, answer: "It is 5104413.", pages: [1] }]);
  expect(fixed.prompts[1]).toContain("9999999 is not on the pages");
  expect(fixed.events.at(-1)).toMatchObject({ type: "answer", text: "It is 5104413." });
  const stuck = await run("water pump number?", [bad, bad]);
  expect(stuck.events.at(-1)!.type).toBe("unsure");
  expect(JSON.stringify(stuck.events)).not.toContain("9999999");
});

test("unusable replies, missing pages and unknown answers are not shown as answers", async () => {
  const last = async (...replies: unknown[]) => (await run("water pump?", replies)).events.at(-1)!.type;
  expect(await last("Sure! It is", "Sure! It is")).toBe("unsure");
  expect(await last({ found: true, answer: "Yes.", pages: [9] }, { found: true, answer: "Yes.", pages: [] })).toBe("unsure");
  expect(await last({ found: false, answer: "", pages: [] })).toBe("unsure");
});

test("the pages are kept when the AI fails or has no key", async () => {
  const failed = await run("water pump?", [Object.assign(new Error("secret"), { status: 429 })]);
  expect(failed.events.map((event) => event.type)).toEqual(["sources", "error"]);
  expect(JSON.stringify(failed.events)).not.toContain("secret");
  expect((await run("water pump?", null)).events.map((event) => event.type)).toEqual(["sources"]);
});

test("numbers from the question or a page are not stray", () => {
  expect(strayNumbers("8927593 and AB-1234", "is it ab1234?", pages)).toEqual([]);
  expect(strayNumbers("8927594", "", pages)).toEqual(["8927594"]);
});
