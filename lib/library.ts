import { embedQuestion } from "./embed.ts";
import { loadPassages } from "./pages.ts";
import { createSearch, type Search } from "./search.ts";
import { hasLocalVectors, hasUpstash, local, upstash } from "./store.ts";

/** Where the vectors are kept, or null if the manuals are not connected. */
export const searchPlace = () => (hasUpstash() ? "Upstash Vector" : hasLocalVectors() ? "a local file" : null);

let search: Search | undefined;

/** Open the manuals once and keep them for later questions. */
export function manualSearch(): Search {
  if (!search) {
    const passages = loadPassages();
    search = createSearch(passages, hasUpstash() ? upstash() : local(passages), embedQuestion);
  }
  return search;
}
