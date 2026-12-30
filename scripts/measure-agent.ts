/**
 * Does the agent help? Reads public tables through the running app (npm run dev) in two ways:
 * with one simple AI call on the whole page, and with the app, scored before and after the
 * agent's changes.
 *
 *   node scripts/measure-agent.ts read <folder of images> [how many] [practice]
 *   node scripts/measure-agent.ts score <ground_truth.csv> [practice]
 *
 * Reading stops when the free AI limit is reached, and continues from there next time.
 */
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { add, score, type Score, type Values } from "../lib/score.ts";
import type { Result, StreamEvent } from "../lib/types.ts";

const WAYS = ["agent", "once"] as const;
const [, , command, path, ...options] = process.argv;
const practice = options.includes("practice");
const OUT = join("results", practice ? "practice" : "test");
type Way = (typeof WAYS)[number];
const APP = process.env.APP_URL || "http://localhost:3210";
/**
 * Rows where the public answer key does not match the page, checked by eye. `page` is the printed
 * part number, or null for a row that is not on the page. A value that is left out was right.
 */
type Fix = { image: string; item: string; key: string; page?: string | null; quantity?: string };
/** Tables seen while the agent was being built. They are never part of the test. */
const PRACTICE = new Set([4, 10, 17, 24, 36, 41].map((figure) => `figure_${figure}__table_1.png`));
type Saved = { image: string; model: string; seconds: number; result: Result };
const nameOf = (way: Way, image: string) => join(OUT, way, image.replace(/\.png$/, ".json"));

async function readOne(way: Way, folder: string, image: string): Promise<Saved | string> {
  const body = new FormData();
  body.append("image", new Blob([readFileSync(join(folder, image))]), image);
  const started = Date.now();
  const response = await fetch(`${APP}/api/read`, { method: "POST", body, headers: { origin: APP, "x-read": way } });
  if (!response.ok) return ((await response.json()) as { message: string }).message;
  const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as StreamEvent);
  const last = events.at(-1);
  if (last?.type !== "result") return last?.type === "error" ? last.message : "The app stopped.";
  const steps = events.flatMap((event) => (event.type === "step" ? [event.step] : []));
  // A reading that was cut short would make the comparison unfair, so it is not kept.
  const cut = steps.find(({ title }) => title === "The AI stopped early" || title.startsWith("Could not read “"));
  if (cut) return `${cut.title}: ${cut.detail}`;
  const model = [...new Set(steps.flatMap(({ detail }) => detail?.match(/Read by (\S+)/)?.[1] ?? []))].join(" + ");
  return { image, model, seconds: Math.round((Date.now() - started) / 1000), result: last.result };
}

async function read(folder: string, count: number) {
  for (const way of WAYS) mkdirSync(join(OUT, way), { recursive: true });
  // A fixed shuffle, so that an unfinished test is still a fair mix of tables.
  const order = (image: string) => createHash("sha256").update(image).digest("hex");
  const images = readdirSync(folder).filter((file) => file.endsWith(".png") && PRACTICE.has(file) === practice).sort((a, b) => (order(a) < order(b) ? -1 : 1));
  const missing = (image: string) => WAYS.filter((way) => !existsSync(nameOf(way, image)));
  const todo = images.filter((image) => missing(image).length);
  console.log(`${images.length - todo.length} of ${images.length} already read both ways`);
  let failures = 0;
  for (const [image, way] of todo.slice(0, count).flatMap((image) => missing(image).map((way) => [image, way] as const))) {
    const saved = await readOne(way, folder, image);
    if (typeof saved === "string") {
      console.log(`${image} ${way}: ${saved}`);
      if (/limit has been reached|switched off|did not accept/.test(saved)) break;
      // Kept, so that a way of reading that often fails does not look better than it is.
      appendFileSync(join(OUT, "failed.jsonl"), JSON.stringify({ image, way, message: saved }) + "\n");
      if (++failures === 3) break;
    } else {
      failures = 0;
      writeFileSync(nameOf(way, image), JSON.stringify(saved, null, 1) + "\n");
      console.log(`${image} ${way}: ${saved.result.requests} requests, ${saved.seconds} s, ${saved.model}`);
    }
    await sleep(3_000);
  }
}

function parseCsv(text: string): string[][] {
  const cells = [...text.matchAll(/("(?:[^"]|"")*"|[^,\r\n]*)(,|\r?\n|$)/g)];
  const rows: string[][] = [[]];
  for (const [, value = "", end] of cells) {
    rows.at(-1)!.push(value.startsWith('"') ? value.slice(1, -1).replaceAll('""', '"') : value);
    if (end === "") break;
    if (end !== ",") rows.push([]);
  }
  return rows.filter((row) => row.length > 1);
}

function report(file: string) {
  const [head, ...lines] = parseCsv(readFileSync(file, "utf8"));
  const at = (name: string) => head!.indexOf(name);
  const truth = new Map<string, Values[]>();
  for (const line of lines) {
    const image = line[at("filename")]!;
    truth.set(image, [...(truth.get(image) ?? []), [line[at("item_no")]!, line[at("part_no")]!, line[at("quantity")]!]]);
  }
  const load = (way: Way) =>
    new Map(
      (existsSync(join(OUT, way)) ? readdirSync(join(OUT, way)) : []).map((name) => {
        const saved = JSON.parse(readFileSync(join(OUT, way, name), "utf8")) as Saved;
        return [saved.image, saved] as const;
      }),
    );
  const agent = load("agent");
  const once = load("once");
  // Only tables read both ways, so that every column below is about the same rows.
  const images = [...agent.keys()].filter((image) => once.has(image));
  const compare = (list: string[]) => {
    const app = list.map((image) => score(agent.get(image)!.result, truth.get(image)!));
    const single = list.map((image) => score(once.get(image)!.result, truth.get(image)!));
    return { app, single, all: add(app), one: add(single) };
  };
  const summary = (title: string, list: string[]) => {
    const { all, one } = compare(list);
    const line = (right: number, { missing, extra }: Score, requests: number) => ({
      right, of: all.rows, percent: ((100 * right) / all.rows).toFixed(1), missing, extra, requests,
    });
    const requests = (from: Map<string, Saved>) => list.reduce((sum, image) => sum + from.get(image)!.result.requests, 0);
    console.log(`\n${title}: ${list.length} tables`);
    console.table({
      "one simple call": line(one.rightAfter, one, requests(once)),
      "app, before the agent": { ...line(all.rightBefore, all, 0), requests: "" },
      "app, after the agent": line(all.rightAfter, all, requests(agent)),
    });
    return all;
  };

  if (!images.length) return console.log("No tables have been read both ways yet.");
  summary("Answer key as published", images);
  const fixes = JSON.parse(readFileSync("results/key-fixes.json", "utf8")) as Fix[];
  for (const { image, item, key, page, quantity } of fixes) {
    const rows = truth.get(image) ?? [];
    const row = rows.find((values) => values[0] === item && values[1] === key);
    if (!row) throw new Error(`No row in the answer key for ${image}, item ${item}`);
    if (page === null) rows.splice(rows.indexOf(row), 1);
    if (page) row[1] = page;
    if (quantity) row[2] = quantity;
  }
  const { fixed, broken, wrong, wrongFlagged } = summary(`With ${fixes.length} rows of the key corrected`, images);
  console.log({ fixed, broken, wrong, wrongFlagged });
  const sameModel = images.filter((image) => agent.get(image)!.model === once.get(image)!.model);
  if (sameModel.length && sameModel.length < images.length) summary("Only tables read by the same model both ways", sameModel);

  const { app, single } = compare(images);
  console.table(images.map((image, i) => ({
    image: image.replace("__table_1.png", ""), rows: app[i]!.rows, once: single[i]!.rightAfter,
    before: app[i]!.rightBefore, after: app[i]!.rightAfter,
    models: [...new Set([agent, once].map((from) => from.get(image)!.model.split("/")[0]))].join(", "),
  })));
}

if (command === "read" && path) await read(path, Number(options.find((option) => /^\d+$/.test(option)) ?? 1000));
else if (command === "score" && path) report(path);
else console.log(`Use: read <folder> [how many], or score <ground_truth.csv>. Add "practice" for the practice tables.`);
