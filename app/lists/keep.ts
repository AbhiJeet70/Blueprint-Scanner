import { useEffect, useRef, useState } from "react";
import type { Result } from "@/lib/types";

/** Send JSON to this app. Fails with a message that can be shown. */
export async function send<T = unknown>(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  const text = body === undefined ? undefined : JSON.stringify(body);
  let response: Response;
  try {
    // Small requests may finish after the page closes. Browsers refuse this for big ones.
    response = await fetch(path, { method, headers: { "content-type": "application/json" }, body: text, keepalive: (text?.length ?? 0) < 20_000 });
  } catch {
    throw new Error("The app could not be reached. Please try again.");
  }
  const reply = (await response.json().catch(() => null)) as (T & { message?: string; code?: string }) | null;
  if (!response.ok) throw Object.assign(new Error(reply?.message || "Something went wrong. Please try again."), { code: reply?.code });
  return reply as T;
}

/** One saved list. Saves run one at a time, so that an older one can never land on a newer one. */
type Target = { id?: string; queue: Promise<void> };

/** Save a list when it first appears, and again a moment after each change. Returns what to tell the person. */
export function useKeep(on: boolean, name: string, result: Pick<Result, "tables" | "decisions">, approved: Set<number>, list?: string): string {
  const [note, setNote] = useState("");
  const { tables, decisions } = result;
  const target = useRef<Target | null>(null);
  const seen = useRef<unknown[]>(list ? [tables, approved] : []);
  /** A change that is waiting to be saved. */
  const waiting = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!on) {
      waiting.current?.();
      target.current = null;
      seen.current = [];
      setNote("");
      return;
    }
    if (seen.current[0] === tables && seen.current[1] === approved) return;
    const first = !target.current && !list;
    const mine = (target.current ??= { id: list, queue: Promise.resolve() });
    seen.current = [tables, approved];
    const say = (text: string) => {
      if (target.current === mine) setNote(text);
    };
    const save = () => {
      waiting.current = null;
      const data = { tables, decisions, approved: [...approved] };
      mine.queue = mine.queue.then(async () => {
        try {
          if (mine.id) await send("PUT", `/api/lists/${mine.id}`, { data });
          else mine.id = (await send<{ id: string }>("POST", "/api/lists", { name: name.slice(0, 200) || "Parts list", data })).id;
          say("Saved to My lists.");
        } catch (error) {
          say(`Not saved. ${(error as Error).message}`);
        }
      });
    };
    say("Saving…");
    if (first) return save();
    waiting.current = save;
    const timer = setTimeout(save, 700);
    return () => clearTimeout(timer);
  }, [on, name, tables, decisions, approved, list]);

  useEffect(() => {
    const flush = () => waiting.current?.();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  return note;
}
