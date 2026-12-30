import Link from "next/link";
import { checkTables } from "@/lib/checks";
import { findPart } from "@/lib/find-part";
import { loadPassages } from "@/lib/pages";
import saved from "@/lib/saved-engine-mounts.json";
import type { Table } from "@/lib/types";
import { Header } from "./header";
import { Replay } from "./replay";

const REQUESTS = [
  "Part numbers and quantities",
  "Stock numbers (NSN)",
  "The figure number and title",
  "How many washers it needs",
  "Which parts come in a kit",
  "The manual this page is from",
];
const STEPS = [
  { title: "Choose a parts page", text: "Upload a scan or photo of the page. Say what you need, or leave it empty to get every part." },
  { title: "The AI reads and checks", text: "It copies each row, then looks again at blanks, gaps and numbers that seem wrong." },
  { title: "Look parts up and download", text: "Fix any cell, find a part elsewhere in the manuals and open the list in Excel." },
];
const REASONS = [
  { title: "Checks its own work", text: "Plain rules test every row. An agent then zooms in on the ones that fail and reads them again." },
  { title: "Knows where parts are used", text: "Pick a part number from your page to see every truck and figure that lists it." },
  { title: "Leaves the last word to you", text: "When the AI changes a cell, you see the old value, the new value and the reason." },
];

const parts = saved.tables[0] as Table;
const odd = new Set(checkTables([parts]).map(({ rowId }) => rowId));
const WASHER = "MS35338-46";
const washer = findPart(WASHER, loadPassages());
const mostPages = Math.max(...washer.trucks.map(({ pages }) => pages));

export default function Home() {
  return (
    <>
      <Header />
      <main className="home">
        <section className="hero">
          <h1>Get the parts list <br /><span className="measured">out of a manual.</span></h1>
          <div className="pitch">
            <p>Upload a page from an equipment manual. You get every part in a table you can check, look up and open in Excel.</p>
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
            <p>Each bar is one part from the Humvee parts list above.</p>
          </div>
          <div className="tally rise">
            <ul aria-hidden="true">
              {parts.rows.map((row) => <li key={row.id} className={odd.has(row.id) ? "off" : undefined} />)}
            </ul>
            <p>{parts.rows.length - odd.size} of {parts.rows.length} parts passed every check.</p>
            <p className="off-note">The other had a letter in a column of numbers. The AI zoomed in and confirmed it.</p>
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
            <h2>Follow a part through the manuals</h2>
            <p>Search 21,000 parts from four trucks. Find one part number, or ask a question in your own words.</p>
            <Link className="button" href="/manuals">Ask the manuals</Link>
          </div>
          <div className="card trail rise">
            <h3>{WASHER}</h3>
            <p>A lock washer from the list above. It is on {washer.total} pages.</p>
            <ul>
              {washer.trucks.map(({ manual, name, pages }) => (
                <li key={manual}>
                  <span>{name}</span>
                  <i aria-hidden="true"><b style={{ width: `${(100 * pages) / mostPages}%` }} /></i>
                  <span>{pages} pages</span>
                </li>
              ))}
            </ul>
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
