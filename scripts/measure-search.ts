/** Counts how often the right page is found for the public questions in data-raw/qa_dataset.json. */
import { readFileSync } from "node:fs";
import { embedQuestion } from "../lib/embed.ts";
import { loadPassages } from "../lib/library.ts";
import { createSearch } from "../lib/search.ts";
import { hasUpstash, local, upstash } from "../lib/store.ts";

const MANUAL = "data-2"; // Every question is about this manual.
const passages = loadPassages();
const store = hasUpstash() ? upstash() : local(passages);
const search = createSearch(passages, store, embedQuestion);
const questions = JSON.parse(readFileSync("data-raw/qa_dataset.json", "utf8")) as { question: string; tsv: string[] }[];

/** The figure whose page holds most of a table's part numbers, or nothing if that page is not in our data. */
function figureOf(file: string): string | undefined {
  const lines = readFileSync(`data-raw/${file}`, "utf8").split(/\r?\n/).slice(1);
  const numbers = lines.map((line) => line.split("\t")[1]).filter(Boolean);
  return passages.find(({ manual, parts }) => {
    const listed = new Set(parts.map((part) => part[1]));
    return manual === MANUAL && numbers.filter((number) => listed.has(number!)).length > numbers.length / 2;
  })?.figure;
}

const cuts = [1, 3, 5];
for (const manual of [MANUAL, null]) {
  let asked = 0;
  const hits = cuts.map(() => 0);
  for (const { question, tsv } of questions) {
    const figures = tsv.map(figureOf).filter(Boolean);
    if (!figures.length) continue;
    asked++;
    const { passages: found } = await search(question, manual);
    const place = found.findIndex((page) => page.manual === MANUAL && figures.includes(page.figure));
    cuts.forEach((cut, i) => {
      if (place >= 0 && place < cut) hits[i]!++;
    });
  }
  const line = cuts.map((cut, i) => `top ${cut}: ${hits[i]}`).join(", ");
  console.log(`${manual ? "Right truck chosen" : "All manuals"} (${store.name}): ${line} of ${asked}`);
}
