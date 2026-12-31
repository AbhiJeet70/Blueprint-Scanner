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
  { title: "AI reads, an agent checks", text: "AI copies each row. If plain rules find a blank, a gap or an odd value, the agent looks again." },
  { title: "Look parts up and download", text: "Fix any cell, find a part elsewhere in the manuals and open the list in Excel." },
];
const REASONS = [
  { title: "Finds the part in the drawing", text: "On the two sample pages, choose a part and its number is circled in the drawing. Your own pages come next." },
  { title: "Knows where parts are used", text: "Pick a part number from your page to see every truck and figure that lists it." },
  { title: "Leaves the last word to you", text: "When the AI changes a cell, you see the old value, the new value and the reason." },
];

/** The four things the agent can do with a row that the rules questioned. */
const ACTIONS = [
  { title: "Zoom in", text: "It must look closer before it changes or confirms anything." },
  { title: "Fix it", text: "If the page clearly shows something else." },
  { title: "Confirm it", text: "If the row was right all along." },
  { title: "Ask you", text: "If the page is unclear. It never has to guess." },
];

const TOOLS = [
  { job: "AI models", names: "Gemma 4, Particle 1 and Nemotron, through OpenRouter" },
  { job: "Agent", names: "LangGraph and LangChain" },
  { job: "Manual search", names: "Hugging Face and Upstash Vector" },
  { job: "Other AI apps", names: "Model Context Protocol (MCP) server" },
  { job: "Website", names: "TypeScript, Next.js, Vercel and Neon Postgres" },
  { job: "Accuracy tests", names: "Python" },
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
          <h1>From manual page <br /><span className="measured">to parts list.</span></h1>
          <div className="pitch">
            <p>Upload a page and get its parts in a table you can open in Excel. Then ask the manuals about any part, and see the pages behind each answer.</p>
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
            <h2>What the agent does</h2>
            <p>Each bar is one part from the Humvee list above. The agent only works on the rows that look wrong.</p>
          </div>
          <div className="tally rise">
            <ul aria-hidden="true">
              {parts.rows.map((row) => <li key={row.id} className={odd.has(row.id) ? "off" : undefined} />)}
            </ul>
            <p>{parts.rows.length - odd.size} of {parts.rows.length} parts passed every check.</p>
            <p className="off-note">The other had the supplier code 7X677 in a column of plain numbers. The agent zoomed in and confirmed it.</p>
            <ol className="actions">
              {ACTIONS.map(({ title, text }) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
            </ol>
          </div>
        </section>

        <section id="how">
          <h2 className="rise">How it works</h2>
          <ol className="route">
            {STEPS.map(({ title, text }) => (
              <li key={title} className="rise"><h3>{title}</h3><p>{text}</p></li>
            ))}
          </ol>
          <div className="made rise">
            <p>Free AI models read your page. The same models answer questions, using only the manual pages.</p>
            <details>
              <summary>See the tools</summary>
              <dl>
                {TOOLS.map(({ job, names }) => <div key={job}><dt>{job}</dt><dd>{names}</dd></div>)}
              </dl>
            </details>
          </div>
        </section>

        <section className="raised">
          <div className="aside rise">
            <h2>Follow a part through the manuals</h2>
            <p>Search 21,000 parts from four trucks. Find one part number, or ask a question in your own words.</p>
            <p>
              The parts data is from <a href="https://huggingface.co/datasets/enginuity2025/enginuity-bench">Enginuity Bench</a>,
              a public dataset built from US Army manuals.
            </p>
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
        <span className="brand">PartsScribe</span>
        <p>By <a href="https://abhijeet70.github.io">Abhijeet Dhali</a>. <a href="https://github.com/AbhiJeet70/PartsScribe">Code</a>. <a href="/privacy">Privacy and disclaimer</a></p>
      </footer>
    </>
  );
}
