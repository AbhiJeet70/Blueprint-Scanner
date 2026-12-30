"use client";

import { useEffect, useRef, useState } from "react";
import practice from "@/lib/practice-tables.json";
import type { Table } from "@/lib/types";
import { at } from "./sheet";

const tables = practice as Table[];
const parts = tables.find(({ title }) => title === "Parts list")!;
const part = parts.columns.findIndex(({ role }) => role === "part_number");
const quantity = parts.columns.findIndex(({ role }) => role === "quantity");

/** What the window shows, and for how long. The movement inside each stage is CSS. */
const STAGES = [
  { status: "Asking", time: 2200 },
  { status: "Reading the page", time: 2600 },
  { status: "Found 3 tables", time: 1900 },
  { status: "Copying the rows", time: 2200 },
  { status: "1 row to check", time: 5200 },
];
const LAST = STAGES.length - 1;

/** A recorded example of a scan on the practice drawing. It calls no AI. */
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

  const now = still ? LAST : stage;
  const state = ["", "reading", "found", "filled", "filled flagged"][now];
  return (
    <figure ref={frame} className={`window replay ${state} ${running || still ? "" : "held"}`}>
      <p className="hidden">
        Example: someone asks for part numbers and quantities. The app finds three tables on the drawing, copies the
        parts list and flags the gasket, because no quantity was read.
      </p>
      <div className="request" aria-hidden="true">
        <span className="typed">Part numbers and quantities</span>
        <span className="state">{STAGES[now]!.status}</span>
      </div>
      <div className="stage" aria-hidden="true">
        <div className="camera">
          <div className="move">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/samples/practice-drawing.png" alt="" width={3000} height={2100} />
            {tables.map(({ id, box }, i) => box && <i key={id} className="find" style={{ ...at(box), transitionDelay: `${i * 350}ms` }} />)}
          </div>
        </div>
        <div className="rows">
          <table className="plain">
            <thead><tr><th>{parts.columns[part]!.name}</th><th>{parts.columns[quantity]!.name}</th></tr></thead>
            <tbody>
              {parts.rows.map(({ id, cells }, i) => (
                <tr key={id} className={cells[quantity] ? undefined : "blank"} style={{ transitionDelay: `${i * 170}ms` }}>
                  <td className="part_number">{cells[part]}</td>
                  <td>{cells[quantity] || <em>None read</em>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <figcaption>
        <span>An example on a made-up drawing, not a live scan.</span>
        {!still && (
          <button type="button" onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</button>
        )}
      </figcaption>
    </figure>
  );
}
