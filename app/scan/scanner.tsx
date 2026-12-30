"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { checkTables } from "@/lib/checks";
import { toCsv } from "@/lib/csv";
import saved from "@/lib/saved-pump-parts.json";
import { shrink } from "@/lib/shrink";
import type { Decision, Result, Row, Step, StreamEvent, Table } from "@/lib/types";
import { Sheet, Tabs } from "../sheet";
import { TableEditor } from "./table-editor";

type Page = { name: string; src: string; blob?: Blob };
type Phase = "idle" | "working" | "done";

const PUMP: Page = { name: "Pump parts page", src: "/samples/pump-parts.png" };
const DRAWING: Page = { name: "Practice drawing", src: "/samples/practice-drawing.png" };
const EMPTY: Result = { tables: [], issues: [], decisions: [], requests: 0 };
const SAVED: Result = { ...EMPTY, tables: saved as Table[], issues: checkTables(saved as Table[]) };
const SAVED_STEPS: Step[] = [
  { title: "Opened a saved reading", detail: "Qwen3.6-27B read this page in July 2026. The AI is not running now." },
  { title: "Checks found nothing more to look at" },
];
const ZOOMS = [1, 1.5, 2, 3, 4];

export function Scanner({ live, example }: { live: boolean; example: boolean }) {
  const [page, setPage] = useState<Page | null>(example ? PUMP : null);
  const [phase, setPhase] = useState<Phase>(example ? "done" : "idle");
  const [steps, setSteps] = useState<Step[]>(example ? SAVED_STEPS : []);
  const [result, setResult] = useState<Result>(example ? SAVED : EMPTY);
  const [approved, setApproved] = useState<Set<number>>(new Set());
  const [problem, setProblem] = useState("");
  const [active, setActive] = useState<number | null>(example ? 1 : null);
  const [zoom, setZoom] = useState(0);
  const [dragging, setDragging] = useState(false);
  const job = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);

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
    setZoom(0);
    setPhase("idle");
    setSteps([]);
    setResult(EMPTY);
    setApproved(new Set());
    setProblem("");
  }

  function openSaved() {
    open(PUMP);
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
    open(current);
    const control = new AbortController();
    job.current = control;
    setPhase("working");
    let finished = false;
    try {
      const blob = current.blob ?? (await (await fetch(current.src, { signal: control.signal })).blob());
      const body = new FormData();
      body.append("image", blob, "page");
      const response = await fetch("/api/read", { method: "POST", body, signal: control.signal });
      if (!response.ok || !response.body) {
        const reply = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(reply?.message ?? "The page could not be read. Please try again.");
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (control.signal.aborted) return;
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line) as StreamEvent;
          if (event.type === "step") setSteps((all) => [...all, event.step]);
          else if (event.type === "error") throw new Error(event.message);
          else {
            finished = true;
            setResult(event.result);
            setActive(event.result.tables[0]?.id ?? null);
          }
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
    const tables = result.tables.map((table) => ({
      ...table,
      rows: table.rows.map((row) =>
        row.id === rowId ? { ...row, cells: table.columns.map((_, i) => (i === column ? value : (row.cells[i] ?? ""))) } : row,
      ),
    }));
    setResult({ ...result, tables, issues: checkTables(tables) });
  }

  const approve = (rowId: number) => setApproved((all) => new Set(all).add(rowId));

  /** Why a row still needs a person, or null if it does not. */
  function doubt(row: Row): string | null {
    if (approved.has(row.id)) return null;
    const last = (kind: Decision["kind"]) => result.decisions.findLast((d) => d.kind === kind && d.rowId === row.id);
    const ask = last("ask");
    if (ask?.kind === "ask") return ask.reason;
    const change = last("changed");
    if (change?.kind === "changed")
      return `The AI changed “${change.from || "blank"}” to “${change.to || "blank"}”. ${change.reason}`;
    if (last("confirmed")) return null;
    const issues = result.issues.filter((issue) => issue.rowId === row.id);
    return issues.length ? issues.map((issue) => issue.message).join(" ") : null;
  }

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
        <h1>Scan an image</h1>
        {alert}
        <div className={dragging ? "drop over" : "drop"} {...drop}>
          <p className="big">Drop an image here</p>
          <p>You can also paste one. PNG, JPEG or WebP.</p>
          <button type="button" className="main" onClick={() => picker.current?.click()}>Choose an image</button>
          {input}
        </div>
        <p className="warning">Don’t upload confidential pages. Images are sent to an outside AI service.</p>
        <h2>Or start with one of these</h2>
        <div className="samples">
          <button type="button" onClick={openSaved}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/samples/pump-parts-small.webp" alt="" />
            <span><strong>{PUMP.name}</strong>44 parts from a public manual, read earlier by AI. Opens at once.</span>
          </button>
          <button type="button" onClick={() => open(DRAWING)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/samples/practice-drawing-small.webp" alt="" />
            <span><strong>{DRAWING.name}</strong>A made-up drawing with three tables, for trying a live reading.</span>
          </button>
        </div>
        <p className="credit">
          The manual page is from{" "}
          <a href="https://huggingface.co/datasets/enginuity2025/enginuity-bench">Enginuity Bench</a>, shared under
          Apache 2.0.
        </p>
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
        <div className={phase === "working" ? "canvas working" : "canvas"} tabIndex={0} role="region" aria-label="Page, scrollable">
          <div style={{ width: `${ZOOMS[zoom]! * 100}%` }}>
            <Sheet src={page.src} alt={page.name} tables={result.tables} active={active} onPick={setActive} />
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
                ? "No tables were found. Try a sharper image, or crop it to the table."
                : waiting
                  ? `${waiting} ${waiting === 1 ? "row needs" : "rows need"} a look`
                  : "No rows are flagged. Compare the values with the page before you rely on them.")}
          </div>
          {phase === "done" && waiting > 0 && <button type="button" onClick={next}>Show me</button>}
          {phase === "working" ? (
            <button type="button" onClick={stop}>Stop</button>
          ) : (
            live && (
              <button type="button" className={phase === "done" ? undefined : "main"} onClick={scan}>
                {phase === "done" ? "Read again" : "Find and read the tables"}
              </button>
            )
          )}
        </div>
        {alert}
        {!live && phase === "idle" && (
          <div className="offline">
            <p>Live reading isn’t connected yet, so this image can’t be read. You can still try the saved example.</p>
            <button type="button" className="main" onClick={openSaved}>Open the saved example</button>
          </div>
        )}

        {shown && (
          <div className="paper">
            <Tabs tables={result.tables} active={active} counts={counts} onPick={setActive} />
            <TableEditor key={shown.id} table={shown} doubt={doubt} onEdit={edit} onApprove={approve} />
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
