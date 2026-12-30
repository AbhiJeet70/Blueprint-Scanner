"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { itemOf, SAMPLE_CALLOUTS, type Callouts } from "@/lib/callouts";
import { checkTables } from "@/lib/checks";
import { toCsv } from "@/lib/csv";
import { readLines } from "@/lib/read-lines";
import saved from "@/lib/saved-engine-mounts.json";
import { shrink } from "@/lib/shrink";
import { doubtOf, MAX_NEED, type Decision, type Result, type Row, type Step, type StreamEvent, type Table, withCell } from "@/lib/types";
import { Sheet, Tabs } from "../sheet";
import { useKeep } from "../lists/keep";
import { NeededPanel } from "./needed";
import { PartPanel } from "./part-panel";
import { TableEditor } from "./table-editor";

type Page = { name: string; src: string; blob?: Blob; callouts?: Callouts };
type Phase = "idle" | "working" | "done";

const MOUNTS: Page = { name: "Humvee engine mounts", src: "/samples/engine-mounts.png", callouts: SAMPLE_CALLOUTS["engine-mounts"] };
const ALTERNATOR: Page = { name: "Tractor alternator", src: "/samples/alternator.png", callouts: SAMPLE_CALLOUTS.alternator };
const EMPTY: Result = { tables: [], issues: [], decisions: [], requests: 0 };
const SAVED: Result = {
  ...EMPTY,
  tables: saved.tables as Table[],
  decisions: saved.decisions as Decision[],
  issues: checkTables(saved.tables as Table[]),
};
const SAVED_STEPS: Step[] = [
  { title: "Opened a saved reading", detail: "Particle 1 read this parts list in December 2026. The AI is not running now." },
  { title: "Copied 17 parts" },
  { title: "Zoomed in on two rows that looked odd", detail: "Both were right. One had the supplier code 7X677 in a column of plain numbers." },
];
const IDEAS = ["Part numbers and quantities", "Stock numbers (NSN)", "The figure number and title"];
const ZOOMS = [1, 1.5, 2, 3, 4];
/** At 200%, the drawing half of a sample fills the viewer. */
const DRAWING_ZOOM = ZOOMS.indexOf(2);

/** `wish` is a request picked on the home page, before there is an image. */
export function Scanner({ live, saving, example, wish }: { live: boolean; saving: "on" | "offered" | "off"; example: boolean; wish: string }) {
  const [page, setPage] = useState<Page | null>(example ? MOUNTS : null);
  const [phase, setPhase] = useState<Phase>(example ? "done" : "idle");
  const [steps, setSteps] = useState<Step[]>(example ? SAVED_STEPS : []);
  const [result, setResult] = useState<Result>(example ? SAVED : EMPTY);
  const [approved, setApproved] = useState<Set<number>>(new Set());
  const [problem, setProblem] = useState("");
  const [active, setActive] = useState<number | null>(example ? 1 : null);
  const [zoom, setZoom] = useState(0);
  const [need, setNeed] = useState(wish);
  /** The request that the result on screen answers. */
  const [asked, setAsked] = useState("");
  const [fact, setFact] = useState<number | null>(null);
  /** A part number being looked up in the manuals. */
  const [part, setPart] = useState<string | null>(null);
  /** The item number circled in the drawing, or "". */
  const [item, setItem] = useState("");
  const [dragging, setDragging] = useState(false);
  const job = useRef<AbortController | null>(null);
  /** Signed-in people's scans are saved. The ready-made example never is. */
  const [fresh, setFresh] = useState(false);
  const kept = useKeep(
    saving === "on" && fresh && phase === "done" && result.tables.length > 0,
    page?.name ?? "",
    result,
    approved,
  );
  const picker = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLDivElement>(null);

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    const src = page?.src;
    return () => {
      if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
    };
  }, [page]);
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const file = event.clipboardData?.files[0];
      if (file) void choose(file);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });

  function open(next: Page | null) {
    job.current?.abort();
    setPage(next);
    setActive(null);
    setFact(null);
    setPart(null);
    setItem("");
    setAsked("");
    setZoom(0);
    setPhase("idle");
    setSteps([]);
    setResult(EMPTY);
    setApproved(new Set());
    setFresh(false);
    setProblem("");
  }

  function openSaved() {
    open(MOUNTS);
    setSteps(SAVED_STEPS);
    setResult(SAVED);
    setActive(SAVED.tables[0]!.id);
    setPhase("done");
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    try {
      const blob = await shrink(file);
      open({ name: file.name, src: URL.createObjectURL(blob), blob });
    } catch {
      setProblem("That file could not be opened. Please choose a PNG, JPEG or WebP image.");
    }
  }

  async function scan() {
    if (!page) return;
    const current = page;
    const request = need.trim();
    open(current);
    setAsked(request);
    const control = new AbortController();
    job.current = control;
    setPhase("working");
    let finished = false;
    try {
      const blob = current.blob ?? (await (await fetch(current.src, { signal: control.signal })).blob());
      const body = new FormData();
      body.append("image", blob, "page");
      if (request) body.append("need", request);
      const response = await fetch("/api/read", { method: "POST", body, signal: control.signal });
      for await (const event of readLines<StreamEvent>(response, "The page could not be read. Please try again.")) {
        if (control.signal.aborted) return;
        if (event.type === "step") setSteps((all) => [...all, event.step]);
        else if (event.type === "error") throw new Error(event.message);
        else {
          finished = true;
          setFresh(true);
          setResult(event.result);
          setActive(event.result.needed?.tables[0]?.id ?? event.result.tables[0]?.id ?? null);
        }
      }
      if (!finished) throw new Error("The connection closed before the page was finished. Please try again.");
      setPhase("done");
    } catch (error) {
      if (control.signal.aborted) return;
      setPhase("idle");
      setProblem(error instanceof TypeError ? "The app could not be reached. Please try again." : (error as Error).message);
    }
  }

  function stop() {
    job.current?.abort();
    setPhase("idle");
  }

  function edit(rowId: number, column: number, value: string) {
    const tables = withCell(result.tables, rowId, column, value);
    setResult({ ...result, tables, issues: checkTables(tables) });
  }

  function pick(next: number | null) {
    flushSync(() => setFact(next));
    document.getElementById("point")?.scrollIntoView({ block: "center", inline: "center" });
  }

  /** Circle an item in the drawing, close enough to read. Choosing it again removes the circle. */
  function showItem(next: string) {
    const same = next === item;
    flushSync(() => {
      setItem(same ? "" : next);
      if (!same) setZoom((now) => Math.max(now, DRAWING_ZOOM));
    });
    const view = canvas.current;
    if (same || !view) return;
    // An item can be on the drawing several times, so centre on all of its circles.
    const circles = [...view.querySelectorAll('.callout[aria-pressed="true"]')].map((circle) => circle.getBoundingClientRect());
    const middle = (sides: number[]) => (Math.min(...sides) + Math.max(...sides)) / 2;
    const frame = view.getBoundingClientRect();
    view.scrollBy({
      left: middle(circles.flatMap(({ left, right }) => [left, right])) - (frame.left + frame.right) / 2,
      top: middle(circles.flatMap(({ top, bottom }) => [top, bottom])) - (frame.top + frame.bottom) / 2,
    });
    view.scrollIntoView({ block: "nearest" });
  }

  /** From a number on the drawing to its row. */
  function showRow(next: string) {
    flushSync(() => setItem(next));
    const row = shown?.rows.find((candidate) => itemOf(candidate, shown) === next);
    if (row) document.getElementById(`row-${row.id}`)?.scrollIntoView({ block: "center" });
  }

  const approve = (rowId: number) => setApproved((all) => new Set(all).add(rowId));

  const doubt = (row: Row) => doubtOf(row, result, approved);

  const counts = new Map(result.tables.map((table) => [table.id, table.rows.filter((row) => doubt(row)).length]));
  const waiting = [...counts.values()].reduce((sum, count) => sum + count, 0);
  const shown = result.tables.find((table) => table.id === active);

  /** Show the next row that needs a person, starting with the table on screen. */
  function next() {
    const table = [shown, ...result.tables].find((candidate) => candidate && counts.get(candidate.id));
    const row = table?.rows.find((candidate) => doubt(candidate));
    if (!table || !row) return;
    flushSync(() => setActive(table.id));
    const element = document.getElementById(`row-${row.id}`);
    element?.scrollIntoView({ block: "center" });
    element?.querySelector("input")?.focus({ preventScroll: true });
  }

  const drop = {
    onDragOver: (event: React.DragEvent) => {
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event: React.DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      setDragging(false);
      void choose(event.dataTransfer.files[0]);
    },
  };
  const input = (
    <input
      ref={picker}
      type="file"
      accept="image/png,image/jpeg,image/webp"
      hidden
      onChange={(event) => {
        void choose(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );
  const alert = problem && <p className="problem" role="alert">{problem}</p>;

  if (!page)
    return (
      <div className="start">
        <div className="card">
          <h1>Start your scan</h1>
          {need ? <p>Choose the page to look in for <strong>“{need}”</strong>.</p> : <p>Choose a parts page from an equipment manual. Other tables work too.</p>}
          {alert}
          <div className={dragging ? "drop over" : "drop"} {...drop}>
            <p className="big">Drop an image here</p>
            <p>You can also paste one. PNG, JPEG or WebP.</p>
            <button type="button" className="main" onClick={() => picker.current?.click()}>Choose an image</button>
            {input}
          </div>
          <p className="warning">Don’t upload confidential pages. They are sent to an outside AI service. You get 3 free scans a day.</p>
          <p className="warning">AI can make mistakes. Check every value with the page before you order or repair anything. <Link href="/privacy">Privacy and disclaimer</Link></p>
          <details className="fate">
            <summary>What happens to your page</summary>
            <p>Your page goes through this app to an outside AI company, which has its own rules and may keep it. This app never saves the page.</p>
            {saving === "on" ? (
              <p>You are signed in, so the parts lists are saved to <Link href="/lists">My lists</Link>. Other visitors can’t open them, but the site’s owner can see them. You can delete them at any time.</p>
            ) : (
              <p>The parts list isn’t saved either. It is gone when you close this tab{saving === "offered" ? <>, unless you <Link href="/sign-in">sign in</Link> first</> : ""}.</p>
            )}
          </details>
          <h2 className="small">Or try one of these</h2>
          <div className="samples">
            <button type="button" onClick={openSaved}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/samples/engine-mounts-small.webp" alt="" />
              <span><strong>{MOUNTS.name}</strong>A drawing and its 17 parts, already read by AI.</span>
            </button>
            <button type="button" onClick={() => open(ALTERNATOR)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/samples/alternator-small.webp" alt="" />
              <span><strong>{ALTERNATOR.name}</strong>A drawing and its 13 parts, for a live scan.</span>
            </button>
          </div>
          <p className="credit">
            Manual pages: <a href="https://huggingface.co/datasets/enginuity2025/enginuity-bench">Enginuity Bench</a>, Apache 2.0.
          </p>
        </div>
      </div>
    );

  return (
    <div className="bench" {...drop}>
      <section className="viewer" aria-label="Page image">
        <div className="bar">
          <h1 title={page.name}>{page.name}</h1>
          <div className="zoom" role="group" aria-label="Zoom">
            <button type="button" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
            <span aria-live="polite">{ZOOMS[zoom]! * 100}%</span>
            <button type="button" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
          </div>
          <button type="button" onClick={() => open(null)}>New image</button>
        </div>
        <div ref={canvas} className={phase === "working" ? "canvas working" : "canvas"} tabIndex={0} role="region" aria-label="Page, scrollable">
          <div style={{ width: `${ZOOMS[zoom]! * 100}%` }}>
            <Sheet
              src={page.src}
              alt={page.name}
              tables={result.tables}
              active={active}
              onPick={setActive}
              point={fact === null ? null : result.needed?.facts[fact]?.box}
              callouts={shown && page.callouts}
              item={item}
              onItem={showRow}
            />
          </div>
        </div>
      </section>

      <section className="results" aria-label="Results">
        <div className="bar">
          <div className="status" aria-live="polite">
            {phase === "working" && "Reading the page. This can take a minute or two."}
            {phase === "idle" && !problem && "Ready to read."}
            {phase === "done" &&
              (result.tables.length === 0
                ? result.needed?.facts.length ? "This page has no tables." : "No tables were found. Try a sharper image, or crop it to the table."
                : waiting
                  ? `${waiting} ${waiting === 1 ? "row needs" : "rows need"} a look`
                  : "No rows are flagged. Compare the values with the page before you rely on them.")}
            {kept && <span className="kept">{kept}</span>}
          </div>
          {phase === "done" && waiting > 0 && <button type="button" onClick={next}>Show me</button>}
          {phase === "working" && <button type="button" onClick={stop}>Stop</button>}
        </div>
        {live && phase !== "working" && (
          <form
            className="need"
            onSubmit={(event) => {
              event.preventDefault();
              void scan();
            }}
          >
            <label>
              What do you need from this page? <span>Optional</span>
              <input
                value={need}
                maxLength={MAX_NEED}
                placeholder="Leave empty to get every table"
                onChange={(event) => setNeed(event.target.value)}
              />
            </label>
            <button type="submit" className={phase === "done" ? undefined : "main"}>
              {phase === "done" ? "Read again" : "Read the page"}
            </button>
            {phase === "idle" && (
              <div className="ideas" role="group" aria-label="Examples">
                {IDEAS.map((idea) => (
                  <button key={idea} type="button" onClick={() => setNeed(idea)}>{idea}</button>
                ))}
              </div>
            )}
          </form>
        )}
        {alert}
        {!live && phase === "idle" && (
          <div className="offline">
            <p>Live reading isn’t connected yet, so this image can’t be read. You can still try the saved example.</p>
            <button type="button" className="main" onClick={openSaved}>Open the saved example</button>
          </div>
        )}

        {phase === "done" && asked && (
          <NeededPanel need={asked} needed={result.needed} tables={result.tables} picked={fact} onPick={pick} />
        )}

        {part && <PartPanel key={part} number={part} onClose={() => setPart(null)} />}

        {shown && (
          <div className="paper">
            <Tabs tables={result.tables} active={active} counts={counts} onPick={setActive} />
            <TableEditor
              key={shown.id}
              table={shown}
              wanted={result.needed?.tables.find(({ id }) => id === shown.id)?.columns}
              doubt={doubt}
              onEdit={edit}
              onApprove={approve}
              onFind={setPart}
              callouts={page.callouts}
              item={item}
              onItem={showItem}
            />
          </div>
        )}

        {steps.length > 0 && (
          <details className="steps" key={phase} open={phase === "working" || result.tables.length === 0}>
            <summary>What happened ({steps.length} {steps.length === 1 ? "step" : "steps"})</summary>
            <ol>
              {steps.map((step, index) => (
                <li key={index}>
                  <strong>{step.title}</strong>
                  {step.detail && <span>{step.detail}</span>}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {step.crop && <img src={step.crop} alt="Enlarged part of the page" />}
                </li>
              ))}
            </ol>
          </details>
        )}
      </section>
      {dragging && <div className="dropping">Drop to open this image</div>}
    </div>
  );
}
