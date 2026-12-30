import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";

/**
 * How often one visitor may do each thing in a day (UTC). Scans and questions share one small free
 * AI quota. Searches from other AI apps use no AI here, only the free search database.
 */
export const DAILY = { scan: 3, question: 10, search: 100 } as const;
export type Use = keyof typeof DAILY;

/** Adds to a count and returns the new total. */
export type Counter = (key: string, by: 1 | -1) => Promise<number>;

const hasRedis = () => Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

export function memoryCounter(): Counter {
  const counts = new Map<string, number>();
  return async (key, by) => {
    if (counts.size >= 10_000) counts.clear();
    const count = (counts.get(key) ?? 0) + by;
    counts.set(key, count);
    return count;
  };
}

function redisCounter(): Counter {
  const redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    retry: { retries: 1 },
    signal: () => AbortSignal.timeout(3_000),
  });
  return async (key, by) => {
    // The count deletes itself after a day.
    const [count] = await redis.multi().incrby(key, by).expire(key, 86_400).exec<[number, number]>();
    return count;
  };
}

// Without a database, each copy of the app keeps its own count, so the limit is only approximate.
const inMemory = memoryCounter();
let shared: Counter | undefined;

/** One home or phone line often has a whole block of IPv6 addresses, so only the first half counts. */
export function network(address: string): string {
  if (!address.includes(":")) return address;
  const mapped = address.match(/:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return mapped[1]!;
  const [head = "", tail] = address.toLowerCase().split("::");
  const start = head.split(":").filter(Boolean);
  const end = tail?.split(":").filter(Boolean) ?? [];
  const zeros = tail === undefined ? [] : Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0");
  return [...start, ...zeros, ...end].slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":");
}

/** Only a scrambled form of an address is kept, and it changes every day. */
function dayKey(what: string, who: string, now: Date): string {
  const day = now.toISOString().slice(0, 10);
  const secret = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.OPENROUTER_API_KEY || process.env.BETTER_AUTH_SECRET || "";
  return `${what}:${day}:${createHash("sha256").update(`${secret}|${day}|${who}`).digest("hex").slice(0, 32)}`;
}

async function add(key: string, counter?: Counter): Promise<{ count: number; counting: Counter }> {
  const counting = counter ?? (hasRedis() ? (shared ??= redisCounter()) : inMemory);
  try {
    return { count: await counting(key, 1), counting };
  } catch (error) {
    console.error("[limit]", (error as Error)?.name);
    return { count: await inMemory(key, 1), counting: inMemory };
  }
}

/** Add one to today's count for someone, and return the total. */
export const countToday = async (what: string, who: string) => (await add(dayKey(what, who, new Date()))).count;

/** `refused` is a message if the visitor has none left today. */
export type Pass = { refused: string | null; giveBack: () => Promise<void> };

/** Count one use before it starts, so that several at once cannot slip through. */
export async function useOne(request: Request, use: Use, counter?: Counter, now = new Date()): Promise<Pass> {
  // Vercel sets this header itself, so a visitor cannot choose it. It is absent on a developer's computer.
  const address = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (!address) return { refused: null, giveBack: async () => {} };

  const key = dayKey(use, network(address), now);
  const { count, counting } = await add(key, counter);
  const giveBack = async () => {
    await counting(key, -1).catch(() => {});
  };
  if (count <= DAILY[use]) return { refused: null, giveBack };
  const refused = {
    scan: `You have used today's ${DAILY.scan} free scans. The saved examples still work, and you can scan again tomorrow.`,
    question: `You have used today's ${DAILY.question} free questions. Please come back tomorrow.`,
    search: `This address has used today's ${DAILY.search} free searches. The find_part tool still works, and searches start again tomorrow.`,
  };
  return { refused: refused[use], giveBack };
}
