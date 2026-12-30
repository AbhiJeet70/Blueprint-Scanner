import { expect, test } from "vitest";
import { retryWhenBusy } from "../lib/retry.ts";

const fail = (status: number, metadata = {}) => Object.assign(new Error(), { status, error: { metadata } });
const calls = (...replies: unknown[]) => {
  let count = 0;
  const call = async () => {
    const reply = replies[count++];
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { call, count: () => count };
};

test("waits out a busy service", async () => {
  const { call, count } = calls(fail(429), fail(503), "table");
  expect(await retryWhenBusy(call, undefined, [1, 1, 1])).toBe("table");
  expect(count()).toBe(3);
});

test("gives up after the last wait", async () => {
  const { call, count } = calls(fail(429), fail(429), fail(429));
  await expect(retryWhenBusy(call, undefined, [1, 1])).rejects.toMatchObject({ status: 429 });
  expect(count()).toBe(3);
});

test.each([fail(401), fail(400), fail(429, { limit_source: "free" })])("does not repeat other failures", async (error) => {
  const { call, count } = calls(error, "table");
  await expect(retryWhenBusy(call, undefined, [1])).rejects.toBe(error);
  expect(count()).toBe(1);
});

test("stops waiting when the person cancels", async () => {
  const control = new AbortController();
  const pending = retryWhenBusy(calls(fail(429), "table").call, control.signal, [60_000]);
  setTimeout(() => control.abort(), 5);
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
});
