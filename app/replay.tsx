"use client";

import { useEffect, useRef, useState } from "react";
import { itemOf, SAMPLE_CALLOUTS } from "@/lib/callouts";
import saved from "@/lib/saved-engine-mounts.json";
import type { Table } from "@/lib/types";
import { at } from "./sheet";

const table = saved.tables[0] as Table;
const column = (name: string) => table.columns.findIndex((candidate) => candidate.name === name);
const COLUMNS = [
  { name: "Item", index: column("ITEM NO") },
  { name: "Supplier", index: column("CAGEC") },
  { name: "Part number", index: column("PART NUMBER") },
  { name: "Qty", index: column("QTY") },
];
/** The row the checks questioned, because its supplier code has a letter in it. */
const odd = table.rows.find(({ cells }) => cells[COLUMNS[1]!.index] === "7X677")!;
const ITEM = itemOf(odd, table);
const drawn = SAMPLE_CALLOUTS["engine-mounts"][ITEM]![0]!;

/** What the window shows, and for how long. The movement inside each stage is CSS. */
const STAGES = [
  { look: "drawing", status: "Asking", time: 2600 },
  { look: "reading", status: "Reading the page", time: 2600 },
  { look: "found", status: `Found ${table.rows.length} parts`, time: 1300 },
  { look: "found filled", status: "Copying the rows", time: 2600 },
  { look: "found filled zoomed flagged", status: "1 row looks odd", time: 3200 },
  { look: "found filled zoomed settled", status: "Checked again: it’s right", time: 3000 },
  { look: "found filled placed settled", status: `Item ${ITEM}, circled in the drawing`, time: 4500 },
];
const LAST = STAGES.length - 1;

/** A replay of a real reading of a public manual page. It calls no AI. */
export function Replay() {
  const [stage, setStage] = useState(0);
  const [paused, setPaused] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [still, setStill] = useState(false);
  const frame = useRef<HTMLElement>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setStill(query.matches);
    update();
    query.addEventListener("change", update);
    const watch = new IntersectionObserver(([entry]) => setOnScreen(entry!.isIntersecting), { threshold: 0.2 });
    watch.observe(frame.current!);
    return () => {
      query.removeEventListener("change", update);
      watch.disconnect();
    };
  }, []);

  const running = !paused && !still && onScreen;
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setStage((now) => (now === LAST ? 0 : now + 1)), STAGES[stage]!.time);
    return () => clearTimeout(timer);
  }, [stage, running]);

  const { look, status } = STAGES[still ? LAST : stage]!;
  return (
    <figure ref={frame} className={`replay ${look} ${running || still ? "" : "held"}`}>
      <p className="hidden">
        Example: a manual is open at a drawing of Humvee engine mounts and its parts list. The app reads the list and copies all {table.rows.length} rows. One supplier
        code looks odd, so the AI zooms in and confirms that it is right. The part is then circled in the drawing.
      </p>
      <div className="request">
        <p className="typed" aria-hidden="true">Every part on this page</p>
        <p className="state" aria-hidden="true">{status}</p>
        {!still && (
          <button type="button" onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</button>
        )}
      </div>
      <div className="stage" aria-hidden="true">
        <div className="camera">
          <div className="move">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/samples/engine-mounts.png" alt="" width={3400} height={2200} />
            <i className="find" style={at(table.box!)} />
              <i className="ring" style={{ left: `${(drawn.left + drawn.right) / 20}%`, top: `${(drawn.top + drawn.bottom) / 20}%` }} />
          </div>
        </div>
        <div className="copied">
          <table>
            <thead><tr>{COLUMNS.map(({ name }) => <th key={name}>{name}</th>)}</tr></thead>
            <tbody>
              {table.rows.map(({ id, cells }, i) => (
                <tr key={id} className={id === odd.id ? "odd" : undefined} style={{ transitionDelay: `${i * 110}ms` }}>
                  {COLUMNS.map(({ name, index }) => <td key={name}>{cells[index]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </figure>
  );
}
