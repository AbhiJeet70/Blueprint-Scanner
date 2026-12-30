import Link from "next/link";
import { checkTables } from "@/lib/checks";
import practice from "@/lib/practice-tables.json";
import saved from "@/lib/saved-pump-parts.json";
import type { Table } from "@/lib/types";
import { Header } from "./header";
import { Replay } from "./replay";

const REQUESTS = [
  "Part numbers and quantities",
  "The title, date and revision",
  "The total and due date",
  "Wire colours and lengths",
  "Every price on this page",
  "Who approved it",
  "The serial number",
];
const STEPS = [
  { title: "Choose a page", text: "Upload a drawing, scan or photo. Then say what you need from it, in your own words." },
  { title: "The AI reads and checks", text: "It copies every table, then looks again at blanks, gaps and numbers that seem wrong." },
  { title: "Correct it and download", text: "See which rows need a look, fix any cell and open the table in Excel." },
];
const REASONS = [
  {
    title: "Checks its own work",
    text: "Plain rules test every row. An agent then zooms in on the ones that fail and reads them again.",
  },
  {
    title: "Shows where it looked",
    text: "Each table is marked on your page, and each value you ask for points to the spot it came from.",
  },
  {
    title: "Leaves the last word to you",
    text: "When the AI changes a cell, you see the old value, the new value and the reason.",
  },
];

const drawing = practice as Table[];
const problems = checkTables(drawing);
const rows = drawing.flatMap((table) => table.rows);
const unsure = rows.filter((row) => problems.some((problem) => problem.rowId === row.id));
const pump = (saved as Table[])[0]!;

export default function Home() {
  return (
    <>
      <Header />
      <main className="home">
        <section className="hero">
          <h1>Get the tables <br /><span className="measured">out of a drawing.</span></h1>
          <div className="pitch">
            <p>Upload a drawing, scan or photo and say what you need. You get rows you can check, correct and open in Excel.</p>
            <p>
              <Link className="button main" href="/scan">Start scanning free</Link>
              <Link className="button" href="/scan?example=1">See an example</Link>
            </p>
          </div>
          <Replay />
        </section>

        <section>
          <h2 className="rise">Ask for what you need</h2>
          <ul className="ideas-list rise">
            {REQUESTS.map((text) => (
              <li key={text}><Link href={`/scan?need=${encodeURIComponent(text)}`} prefetch={false}>{text}</Link></li>
            ))}
          </ul>
        </section>

        <section className="raised">
          <div className="aside rise">
            <h2>Know which rows to check</h2>
            <p>Each bar is a row from the example drawing. {rows.length - unsure.length} of {rows.length} passed every check.</p>
          </div>
          <div className="tally rise">
            {drawing.map((table) => (
              <div key={table.id}>
                <ul aria-hidden="true">
                  {table.rows.map((row) => <li key={row.id} className={unsure.includes(row) ? "off" : undefined} />)}
                </ul>
                <h3>{table.title}, {table.rows.length} rows</h3>
                {table.rows.filter((row) => unsure.includes(row)).map((row) => (
                  <p key={row.id} className="off-note">
                    {row.cells[1]}: {problems.filter((problem) => problem.rowId === row.id).map((problem) => problem.message).join(" ")}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </section>

        <section id="how">
          <h2 className="rise">How it works</h2>
          <ol className="route">
            {STEPS.map(({ title, text }) => (
              <li key={title} className="rise"><h3>{title}</h3><p>{text}</p></li>
            ))}
          </ol>
        </section>

        <section className="raised">
          <div className="aside rise">
            <h2>See a full result</h2>
            <p>A fuel pump page from a public truck manual.</p>
            <Link className="button" href="/scan?example=1">See all {pump.rows.length} rows</Link>
          </div>
          <div className="card report rise">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/samples/pump-parts-small.webp" alt="The page that was read" loading="lazy" />
            <div className="scroll" tabIndex={0} role="region" aria-label={pump.title}>
              <table className="plain">
                <thead><tr><th scope="col">Item</th><th scope="col">Part number</th><th scope="col">Description</th></tr></thead>
                <tbody>
                  {pump.rows.slice(0, 7).map(({ id, cells }) => (
                    <tr key={id}><td>{cells[0]}</td><td>{cells[1]}</td><td>{cells[2]}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section>
          <h2 className="rise">What makes it different</h2>
          <ul className="reasons">
            {REASONS.map(({ title, text }) => (
              <li key={title} className="rise"><h3>{title}</h3><p>{text}</p></li>
            ))}
          </ul>
        </section>

        <section className="raised">
          <h2 className="rise">Look a part up in the manuals</h2>
          <div className="aside rise">
            <p>21,000 parts from four public US Army truck manuals. Ask in your own words, or type a part number. Every answer shows its pages.</p>
            <Link className="button" href="/manuals">Ask the manuals</Link>
          </div>
        </section>

        <section className="last">
          <h2>Stop retyping. <br />Start checking.</h2>
          <div>
            <p>Three free scans a day. No account needed.</p>
            <Link className="button main" href="/scan">Start scanning free</Link>
          </div>
        </section>
      </main>
      <footer className="foot">
        <span className="brand">Blueprint Scanner</span>
        <p>By <a href="https://abhijeet70.github.io">Abhijeet Dhali</a>. <a href="https://github.com/AbhiJeet70/Blueprint-Scanner">Code</a></p>
      </footer>
    </>
  );
}
