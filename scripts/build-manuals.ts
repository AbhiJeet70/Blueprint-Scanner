/**
 * Turns four public manuals into data/manuals.json, one passage per parts-list page.
 * The dataset's tables were written by an AI, so mistakes listed in results/key-fixes.json are corrected here.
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
    // Some rows have the unit of measure as an extra column before the quantity.
    if (cells.length === names.length + 1 && cells.at(-2)?.trim() === "EA") cells.splice(-2, 1);
    return Object.fromEntries(names.map((name, i) => [name, clean(cells[i] ?? "")]));
  });
}

/** The checked tables that are in these manuals, and the PDF page each one is on. */
const CHECKED: Record<string, string> = {
  "data-1-50": "figure_4__table_1.png", "data-1-505": "figure_5__table_1.png",
  "data-2-155": "figure_24__table_1.png", "data-2-543": "figure_8__table_1.png", "data-2-785": "figure_10__table_1.png",
  "data-6-619": "figure_37__table_2.png", "data-6-642": "figure_13__table_1.png", "data-6-826": "figure_9__table_1.png",
  "data-6-866": "figure_42__table_1.png", "data-6-948": "figure_3__table_1.png",
  "data-9-127": "figure_26__table_1.png", "data-9-213": "figure_46__table_1.png",
  "data-9-217": "figure_47__table_1.png", "data-9-361": "figure_48__table_1.png",
};
type Fix = { image: string; item: string; key: string; page?: string | null; quantity?: string };
const fixes = JSON.parse(readFileSync("results/key-fixes.json", "utf8")) as Fix[];
let corrected = 0;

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
    const known = fixes.filter(({ image }) => image === CHECKED[`${manual.id}-${page}`]);
    for (const row of tsv(path)) {
      // Rows that miss a column have their quantity one place too early.
      if (!row.quantity && /^(\d{1,4}|V|AR)$/.test(row.uoc ?? "")) row.quantity = row.uoc!;
      const fix = known.find(({ item, key }) => item === row.item_no && key === row.part_no);
      if (fix?.page) row.part_no = fix.page;
      if (fix?.quantity) row.quantity = fix.quantity;
      if (fix) corrected++;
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
console.log(passages.length, "passages,", corrected, "rows corrected by hand");
