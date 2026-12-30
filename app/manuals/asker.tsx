"use client";

import { useEffect, useRef, useState } from "react";
import type { AskEvent } from "@/lib/ask";
import { MANUALS, type Passage } from "@/lib/manuals";
import { readLines } from "@/lib/read-lines";

const FILES =
  "https://huggingface.co/datasets/enginuity2025/enginuity-bench/blob/main/task-1-component-identification/pdfs";
const EXAMPLES = [
  { manual: "data-2", question: "Which seals does the water pump use?" },
  { manual: "data-2", question: "How many bolts hold the engine end plates?" },
  { manual: "data-9", question: "What parts are in the brake treadle valve?" },
];
const squash = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function Asker({ place, live }: { place: string | null; live: boolean }) {
  const ready = place !== null;
  const [manual, setManual] = useState("data-2");
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [working, setWorking] = useState(false);
  const [events, setEvents] = useState<AskEvent[]>([]);
  const [problem, setProblem] = useState("");
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);

  async function ask(text: string, where: string) {
    job.current?.abort();
    const control = new AbortController();
    job.current = control;
    setAsked(text);
    setEvents([]);
    setProblem("");
    setWorking(true);
    try {
      const response = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: text, manual: where || null }),
        signal: control.signal,
      });
      for await (const event of readLines<AskEvent>(response, "The question could not be sent. Please try again.")) {
        if (control.signal.aborted) return;
        setEvents((all) => [...all, event]);
      }
    } catch (error) {
      if (control.signal.aborted) return;
      setProblem(error instanceof TypeError ? "The app could not be reached. Please try again." : (error as Error).message);
    }
    setWorking(false);
  }

  const sources = events.find((event) => event.type === "sources");
  const answer = events.find((event) => event.type === "answer");
  const note = events.find((event) => event.type === "unsure" || event.type === "error");
  const pages = sources?.passages.map((passage, i) => ({ passage, number: i + 1, used: answer?.used.includes(i + 1) ?? false }));
  // Pages behind the answer come first. The sort keeps the order otherwise.
  pages?.sort((a, b) => Number(b.used) - Number(a.used));

  return (
    <>
      <div className="split">
        <div className="intro">
          <h1>Ask the manuals</h1>
          <p>
            Search 21,000 parts from four public US Army truck manuals. Ask in your own words, or type a part number.
          </p>
        </div>
        <div className="window">
          {!ready && <p className="problem">The manuals are not connected yet.</p>}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (question.trim().length >= 3) void ask(question.trim(), manual);
            }}
          >
            <label>
              Truck
              <select value={manual} onChange={(event) => setManual(event.target.value)}>
                {MANUALS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                <option value="">All four (less exact)</option>
              </select>
            </label>
            <label className="question">
              Question or part number
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                maxLength={300}
                placeholder="Which seals does the water pump use?"
              />
            </label>
            <button className="main" disabled={!ready || working || question.trim().length < 3}>
              {working ? "Looking…" : "Ask"}
            </button>
          </form>

          {!asked && ready && (
            <div className="examples">
              <h2>Try one of these</h2>
              {EXAMPLES.map((example) => (
                <button
                  key={example.question}
                  type="button"
                  onClick={() => {
                    setManual(example.manual);
                    setQuestion(example.question);
                    void ask(example.question, example.manual);
                  }}
                >
                  {example.question}
                  <span>{MANUALS.find(({ id }) => id === example.manual)!.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div aria-live="polite">
        {problem && <p className="problem">{problem}</p>}
        {asked && !problem && (
          <div className="answer">
            <h2>{asked}</h2>
            {working && !answer && !note && (
              <p>{sources ? "Found some pages. Writing an answer from them…" : "Searching the manuals…"}</p>
            )}
            {answer?.type === "answer" && (
              <>
                <p className="text">{answer.text}</p>
                <p className="care">Written by AI from the marked {answer.used.length === 1 ? "page" : "pages"} below. Check it before you order a part.</p>
              </>
            )}
            {note && "message" in note && <p>{note.message}</p>}
            {!working && sources && !sources.passages.length && <p>Nothing in the manuals matches that.</p>}
            {!live && sources && sources.passages.length > 0 && <p>AI answers aren’t connected, but these pages match.</p>}
          </div>
        )}
      </div>

      {pages && pages.length > 0 && (
        <section aria-label="Manual pages">
          {sources!.total > pages.length && (
            <p className="total">{sources!.total} pages list this part. These are the first {pages.length}.</p>
          )}
          {pages.map(({ passage, used }, i) => (
            <Source key={passage.id} passage={passage} used={used} exact={sources!.exact} open={used || (!answer && i === 0)} />
          ))}
        </section>
      )}
      <p className="credit">
        The manuals are approved for public release. Their tables come from{" "}
        <a href="https://huggingface.co/datasets/enginuity2025/enginuity-bench">Enginuity Bench</a> (Apache 2.0) and were
        read by AI. Only rows whose part number is also in the PDF’s text are included, so some parts are missing.
        {place && ` Search by meaning uses ${place}.`}
      </p>
    </>
  );
}

function Source({ passage, used, exact, open }: { passage: Passage; used: boolean; exact: string[]; open: boolean }) {
  const manual = MANUALS.find(({ id }) => id === passage.manual)!;
  const wanted = new Set(exact.map(squash));
  return (
    <details className="paper source" open={open}>
      <summary>
        <strong>{passage.title || `Figure ${passage.figure}`}</strong>
        <span>{manual.name}, figure {passage.figure}, PDF page {passage.page}</span>
        {used && <em>Used in the answer</em>}
      </summary>
      <div className="scroll" tabIndex={0} role="region" aria-label={passage.title || "Parts"}>
        <table className="plain">
          <thead>
            <tr><th scope="col">Item</th><th scope="col">Part number</th><th scope="col">Description</th><th scope="col">Qty</th></tr>
          </thead>
          <tbody>
            {passage.parts.map((part, i) => (
              <tr key={i} className={wanted.has(squash(part[1])) ? "match" : undefined}>
                <td>{part[0]}</td><td className="part_number">{part[1]}</td><td>{part[2]}</td><td>{part[3]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="from">
        {manual.number}. <a href={`${FILES}/${manual.id}.pdf`}>Open the full manual</a>
      </p>
    </details>
  );
}
