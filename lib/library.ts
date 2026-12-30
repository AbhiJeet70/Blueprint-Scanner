import { readFileSync } from "node:fs";
import { join } from "node:path";
import { embedQuestion } from "./embed.ts";
import type { Passage } from "./manuals.ts";
import { createSearch, type Search } from "./search.ts";
import { hasLocalVectors, hasUpstash, local, upstash } from "./store.ts";

/** Where the vectors are kept, or null if the manuals are not connected. */
export const searchPlace = () => (hasUpstash() ? "Upstash Vector" : hasLocalVectors() ? "a local file" : null);

export const loadPassages = () =>
  JSON.parse(readFileSync(join(process.cwd(), "data", "manuals.json"), "utf8")) as Passage[];

let search: Search | undefined;

/** Open the manuals once and keep them for later questions. */
export function manualSearch(): Search {
  if (!search) {
    const passages = loadPassages();
    search = createSearch(passages, hasUpstash() ? upstash() : local(passages), embedQuestion);
  }
  return search;
}
