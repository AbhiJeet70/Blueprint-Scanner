import { AIMessage } from "@langchain/core/messages";
import sharp from "sharp";
import { expect, test } from "vitest";
import type { Models } from "../lib/model.ts";
import { readOnce } from "../lib/once.ts";
import type { StreamEvent } from "../lib/types.ts";

async function read(reply: string | Error) {
  const image = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#fff" } }).jpeg().toBuffer();
  let calls = 0;
  const models: Models = {
    read: async () => {
      calls++;
      if (reply instanceof Error) throw reply;
      return new AIMessage(reply);
    },
    think: () => Promise.reject(new Error("The simple reading must not use the agent.")),
  };
  const events: StreamEvent[] = [];
  for await (const event of readOnce(image, models)) events.push(event);
  return { last: events.at(-1)!, calls };
}
const table = (part: string) => ({ columns: [{ name: "PART", role: "part_number" }], rows: [[part]] });

test("reads every table in one call and numbers rows across them", async () => {
  const { last, calls } = await read(JSON.stringify({ tables: [table("A-1"), table("B-2")] }));
  expect(calls).toBe(1);
  expect(last).toMatchObject({
    type: "result",
    result: { requests: 1, decisions: [], tables: [{ rows: [{ id: 1, cells: ["A-1"] }] }, { rows: [{ id: 2, cells: ["B-2"] }] }] },
  });
});

test("reports a broken reply or a failed call", async () => {
  expect((await read("not json")).last.type).toBe("error");
  expect((await read(new Error("secret detail"))).last).toEqual({ type: "error", message: expect.not.stringContaining("secret") });
});
