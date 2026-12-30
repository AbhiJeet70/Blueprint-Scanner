import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Passage } from "./manuals.ts";

let pages: Passage[] | undefined;

/** Every parts-list page. Read from the file once, then kept. */
export const loadPassages = () =>
  (pages ??= JSON.parse(readFileSync(join(process.cwd(), "data", "manuals.json"), "utf8")) as Passage[]);
