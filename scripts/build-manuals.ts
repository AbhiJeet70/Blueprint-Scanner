/**
 * Turns four public manuals into data/manuals.json, one passage per parts-list page.
 * Needs data-raw/ to hold each manual's tables, its manifest and its text from `pdftotext -layout`.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { MANUALS, type Part, type Passage } from "../lib/manuals.ts";

const RAW = "data-raw";
const clean = (text: string) => text.replace(/\s+/g, " ").trim();
const squash = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

function tsv(path: string): Record<string, string>[] {
  const [head = "", ...lines] = readFileSync(path, "utf8").split(/\r?\n/);
  const names = head.split("\t");
  return lines.filter(Boolean).map((line) => {
    const cells = line.split("\t");
    return Object.fromEntries(names.map((name, i) => [name, clean(cells[i] ?? "")]));
  });
}

const passages: Passage[] = [];
for (const manual of MANUALS) {
  const pages = readFileSync(`${RAW}/${manual.id}.txt`, "utf8").split("\f");
  const figures = new Map<number, { number: string; page: number }>();
  for (const row of tsv(`${RAW}/${manual.id}/dataset_manifest_local.tsv`)) {
    const page = Number(row.tsv_path!.match(/page_(\d+)/)?.[1]);
    if (!figures.has(page))
      figures.set(page, { number: row.figure!, page: Number(row.figure_path!.match(/page_(\d+)/)?.[1]) });
  }
  let kept = 0, dropped = 0, titled = 0;
  for (const [page, figure] of [...figures].sort(([a], [b]) => a - b)) {
    const path = `${RAW}/${manual.id}/table_data/page_${page}.tsv`;
    if (!existsSync(path)) continue;
    const text = squash(pages[page - 1] ?? "");
    const parts: Part[] = [];
    for (const row of tsv(path)) {
      const number = squash(row.part_no ?? "");
      // The tables were made by an AI, so keep a row only if its number is printed on the page.
      if (number.length >= 3 && text.includes(number)) {
        parts.push([row.item_no ?? "", row.part_no!, row.description ?? "", row.quantity ?? ""]);
        kept++;
      } else dropped++;
    }
    if (!parts.length) continue;
    const caption = (pages[figure.page - 1] ?? "").match(/F(?:igure|IGURE|IG\.?)\s*\w+(?:-\w+)?\.?\s+([A-Za-z][^\n]{3,140})/)?.[1];
    const title = clean(clean(caption ?? "").replace(/\(?\bSheet\s.*$/i, "").replace(/[.\s]+$/, ""));
    if (title) titled++;
    passages.push({ id: `${manual.id}-${page}`, manual: manual.id, page, figure: figure.number.split("_")[0]!, title, parts });
  }
  console.log(manual.id, { kept, dropped, titled, passages: passages.filter((p) => p.manual === manual.id).length });
}
writeFileSync("data/manuals.json", "[\n" + passages.map((p) => JSON.stringify(p)).join(",\n") + "\n]\n");
console.log(passages.length, "passages");
