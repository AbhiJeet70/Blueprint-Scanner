import { afterEach, expect, test, vi } from "vitest";
import { refundFaults } from "../lib/http.ts";
import { DAILY, memoryCounter, network, useOne as pass, type Counter, type Use } from "../lib/limit.ts";

const from = (address?: string) =>
  new Request("https://example.com", { headers: address ? { "x-vercel-forwarded-for": address } : {} });
const useOne = async (request: Request, use: Use, counter?: Counter, now?: Date) =>
  (await pass(request, use, counter, now)).refused;
const today = new Date("2026-12-30T12:00:00Z");
afterEach(() => vi.restoreAllMocks());

test("a visitor gets a set number of scans, then a clear message, then more the next day", async () => {
  const counter = memoryCounter();
  const scan = (address: string, now = today) => useOne(from(address), "scan", counter, now);
  for (let i = 0; i < DAILY.scan; i++) expect(await scan("203.0.113.5")).toBeNull();
  expect(await scan("203.0.113.5")).toContain("free scans");
  expect(await scan("203.0.113.6")).toBeNull();
  expect(await useOne(from("203.0.113.5"), "question", counter, today)).toBeNull();
  expect(await scan("203.0.113.5", new Date("2026-12-31T00:00:01Z"))).toBeNull();
});

test("addresses are never stored as they are", async () => {
  const keys: string[] = [];
  await useOne(from("203.0.113.5"), "scan", async (key) => keys.push(key), today);
  expect(keys[0]).toMatch(/^scan:2026-12-30:[0-9a-f]{32}$/);
});

test("changing the end of an IPv6 address does not give more scans", () => {
  expect(network("2001:db8:1:2:aaaa::1")).toBe(network("2001:0db8:0001:0002:bbbb:1:2:3"));
  expect(network("2001:db8::1")).toBe("2001:db8:0:0");
  expect(network("2001:db8:1:2::1")).not.toBe(network("2001:db8:1:3::1"));
  expect(network("::ffff:203.0.113.5")).toBe("203.0.113.5");
});

test("a broken database does not stop the app or remove the limit", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = () => Promise.reject(new Error("secret detail"));
  for (let i = 0; i < DAILY.scan; i++) expect(await useOne(from("198.51.100.9"), "scan", broken, today)).toBeNull();
  expect(await useOne(from("198.51.100.9"), "scan", broken, today)).toContain("free scans");
});

test("there is no limit on a developer's own computer", async () => {
  const counter = vi.fn(memoryCounter());
  expect(await useOne(from(), "scan", counter, today)).toBeNull();
  expect(counter).not.toHaveBeenCalled();
});

test("a scan that the AI service failed is given back, and other scans are not", async () => {
  const counter = memoryCounter();
  type Event = { type: string; refund?: boolean };
  async function scan(last: Event) {
    const request = from("203.0.113.7");
    const { refused, giveBack } = await pass(request, "scan", counter, today);
    async function* events(): AsyncGenerator<Event> {
      yield last;
    }
    if (!refused) for await (const _ of refundFaults(events(), request, giveBack));
    return refused;
  }
  for (let i = 0; i < 5; i++) expect(await scan({ type: "error", refund: true })).toBeNull();
  for (let i = 0; i < DAILY.scan; i++) expect(await scan(i ? { type: "result" } : { type: "error" })).toBeNull();
  expect(await scan({ type: "result" })).toContain("free scans");
});
